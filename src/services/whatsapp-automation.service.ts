import { WhatsAppAutomationRule } from '../models/WhatsAppAutomationRule';
import { Op } from 'sequelize';
import { Student } from '../models/Student';
import { WhatsAppBotConfig } from '../models/WhatsAppBotConfig';
import { WhatsAppMessage } from '../models/WhatsAppMessage';
import { whatsappContactsService } from './whatsapp-contacts.service';
import { whatsappService } from './whatsapp.service';
import {
  isWithinFollowUpHours,
  selectFollowUpLeads,
  FOLLOW_UP_EVENT,
  FOLLOW_UP_LOOKBACK_DAYS,
} from './whatsapp-followup.rules';

/**
 * These events reach people outside WhatsApp's 24-hour reply window, where Meta rejects free text,
 * so they fall back to an approved template when the rule has none of its own.
 */
const DEFAULT_EVENT_TEMPLATES: Record<string, string> = {
  [FOLLOW_UP_EVENT]: 'nomads_studio_welcome',
  new_inquiry_ack: 'nomads_studio_welcome',
};

const DEFAULT_AUTOMATIONS: Array<{
  eventKey: string;
  title: string;
  description: string;
  isEnabled: boolean;
  messageBody: string;
}> = [
  {
    eventKey: 'registration_welcome',
    title: 'Registration welcome',
    description: 'A new student submits an Academy enrollment form',
    isEnabled: true,
    messageBody:
      'Hi {{name}}, welcome to 2NOMADS Academy! We received your enrollment for {{course}}. Our admissions desk will reach out shortly.',
  },
  {
    eventKey: 'new_inquiry_ack',
    title: 'New inquiry acknowledgment',
    description: 'Someone submits a Studio or Academy inquiry on the website',
    isEnabled: false,
    messageBody:
      'Hi {{name}}, thank you for contacting 2NOMADS Design Studio & Academy! Our team has received your inquiry and will reply shortly.',
  },
  {
    eventKey: 'class_reminder',
    title: 'Class & workshop reminder',
    description: 'A scheduled studio session or masterclass is coming up',
    isEnabled: false,
    messageBody:
      'Hi {{name}}, friendly reminder about your upcoming 2NOMADS session ({{course}}). See you at Bhosari Studio!',
  },
  {
    eventKey: 'followup_24h',
    title: '24-hour follow-up',
    description: 'An active lead has not replied within 24 hours',
    isEnabled: false,
    messageBody:
      'Hi {{name}}, checking in from 2NOMADS! Let us know if you would like to schedule a studio visit or speak with a mentor.',
  },
  {
    eventKey: 'fee_reminder',
    title: 'Fee & installment reminder',
    description: 'An enrollment fee installment is marked due',
    isEnabled: false,
    messageBody:
      'Hi {{name}}, this is a gentle reminder regarding your upcoming 2NOMADS Academy installment. Reply here if you need assistance.',
  },
];

export class WhatsAppAutomationService {
  private initPromise: Promise<void> | null = null;
  private isFollowUpRunning = false;

  async ensureSeeded(): Promise<void> {
    if (!this.initPromise) {
      this.initPromise = (async () => {
        await WhatsAppAutomationRule.sync();
        for (const item of DEFAULT_AUTOMATIONS) {
          await WhatsAppAutomationRule.findOrCreate({
            where: { eventKey: item.eventKey },
            defaults: item,
          });
        }
      })();
    }
    return this.initPromise;
  }

  async listRules(): Promise<WhatsAppAutomationRule[]> {
    await this.ensureSeeded();
    return WhatsAppAutomationRule.findAll({ order: [['createdAt', 'ASC']] });
  }

  async updateRule(
    eventKey: string,
    patch: { isEnabled?: boolean; templateName?: string | null; messageBody?: string }
  ): Promise<WhatsAppAutomationRule | null> {
    await this.ensureSeeded();
    const rule = await WhatsAppAutomationRule.findOne({ where: { eventKey } });
    if (!rule) return null;
    await rule.update({
      ...(patch.isEnabled !== undefined ? { isEnabled: patch.isEnabled } : {}),
      ...(patch.templateName !== undefined ? { templateName: patch.templateName } : {}),
      ...(patch.messageBody !== undefined ? { messageBody: patch.messageBody } : {}),
    });
    return rule;
  }

  async triggerEvent(
    eventKey: string,
    opts: { phone: string; name?: string; vars?: Record<string, string> }
  ): Promise<void> {
    try {
      await this.ensureSeeded();
      const rule = await WhatsAppAutomationRule.findOne({ where: { eventKey } });
      if (!rule || !rule.isEnabled) return;

      const phone = whatsappService.normalizePhoneNumber(opts.phone);
      if (!phone || phone.length < 8) return;

      const name = opts.name || 'there';
      const course = opts.vars?.course || '2NOMADS Program';
      const templateName = rule.templateName || DEFAULT_EVENT_TEMPLATES[eventKey] || null;
      const text = rule.messageBody
        .replace(/\{\{\s*name\s*\}\}/gi, name)
        .replace(/\{\{\s*course\s*\}\}/gi, course);

      const res = templateName
        ? await whatsappService.sendTemplateMessage(phone, templateName, [name, course])
        : await whatsappService.sendTextMessage(phone, text);

      await WhatsAppMessage.create({
        waMessageId: res.messageId || null,
        phoneNumber: phone,
        contactName: opts.name || null,
        direction: 'outbound',
        messageType: templateName ? 'template' : 'text',
        body: templateName ? `[Template: ${templateName}] ${name} | ${course}` : text,
        templateName,
        isAiGenerated: true,
        status: res.success ? 'sent' : 'failed',
        errorMessage: res.error || null,
        metadata: { automationEvent: eventKey },
        timestamp: new Date(),
      });

      if (res.success) {
        await rule.update({
          lastTriggeredAt: new Date(),
          triggerCount: rule.triggerCount + 1,
        });
      }
    } catch (err) {
      console.error(`[WhatsAppAutomationService] Failed to trigger ${eventKey}:`, err);
    }
  }

  /**
   * Sends one follow-up to each lead who went quiet after our last message.
   */
  async processFollowUps(now = new Date()): Promise<void> {
    if (this.isFollowUpRunning || !isWithinFollowUpHours(now)) return;
    this.isFollowUpRunning = true;
    try {
      await this.ensureSeeded();
      const rule = await WhatsAppAutomationRule.findOne({ where: { eventKey: FOLLOW_UP_EVENT } });
      if (!rule?.isEnabled) return;

      const since = new Date(now.getTime() - FOLLOW_UP_LOOKBACK_DAYS * 24 * 60 * 60 * 1000);
      const [messages, optedOut, config, closedStudents] = await Promise.all([
        WhatsAppMessage.findAll({
          where: { timestamp: { [Op.gte]: since } },
          order: [['timestamp', 'ASC']],
        }),
        whatsappContactsService.getOptedOutSet(),
        WhatsAppBotConfig.findOne({ order: [['createdAt', 'ASC']] }),
        Student.findAll({
          where: { status: { [Op.in]: ['enrolled', 'dropped'] } },
          attributes: ['phone', 'whatsappNumber'],
        }),
      ]);

      const excluded = new Set<string>([...optedOut, ...(config?.pausedPhones || [])]);
      for (const s of closedStudents) {
        excluded.add(whatsappService.normalizePhoneNumber(s.whatsappNumber || s.phone));
      }

      for (const lead of selectFollowUpLeads(messages, excluded, now)) {
        await this.triggerEvent(FOLLOW_UP_EVENT, {
          phone: lead.phoneNumber,
          name: lead.contactName,
          vars: { course: 'our courses and studio services' },
        });
      }
    } catch (err) {
      console.error('[WhatsAppAutomationService] Follow-up run failed:', err);
    } finally {
      this.isFollowUpRunning = false;
    }
  }
}

export const whatsappAutomationService = new WhatsAppAutomationService();

if (process.env.NODE_ENV !== 'test') {
  const timer = setInterval(() => {
    void whatsappAutomationService.processFollowUps();
  }, 10 * 60 * 1000);
  timer.unref?.();
}
