import { Op } from 'sequelize';
import { sequelize } from '../config/database';
import { Course } from '../models/Course';
import { Inquiry } from '../models/Inquiry';
import { Student } from '../models/Student';
import {
  WaAudienceSource,
  WaCampaignMessageMode,
  WaCampaignStatus,
  WhatsAppCampaign,
} from '../models/WhatsAppCampaign';
import {
  WaCampaignRecipientStatus,
  WaRecipientSourceType,
  WhatsAppCampaignRecipient,
} from '../models/WhatsAppCampaignRecipient';
import { WhatsAppMessage } from '../models/WhatsAppMessage';
import { BadRequestError, NotFoundError } from '../utils/errors';
import { whatsappBotService } from './whatsapp-bot.service';
import { whatsappService } from './whatsapp.service';

export interface CustomRecipientInput {
  name?: string | null;
  phone: string;
}

export interface AudiencePreviewInput {
  audienceSource: WaAudienceSource;
  audienceFilters?: {
    studentStatus?: string;
    courseId?: string;
    inquiryType?: string;
    inquiryStatus?: string;
  };
  customRecipients?: CustomRecipientInput[];
  customNumbersText?: string;
}

export interface AudienceRecipientCandidate {
  recipientName: string;
  hasCustomName?: boolean;
  phoneNumber: string;
  sourceType: WaRecipientSourceType;
  sourceId: string | null;
  courseTitle?: string;
}

export interface CreateCampaignInput extends AudiencePreviewInput {
  name: string;
  description?: string;
  messageMode: WaCampaignMessageMode;
  templateName?: string;
  languageCode?: string;
  templateParams?: string[];
  headerImageUrl?: string;
  messageBody?: string;
  launchNow?: boolean;
}

const STATUS_RANK: Record<string, number> = {
  queued: 0,
  pending: 0,
  received: 1,
  sent: 1,
  delivered: 2,
  read: 3,
  failed: 4,
};

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

export const DEFAULT_FALLBACK_GREETING_NAME = 'Dear';

const PLACEHOLDER_NAME_REGEX = /^(?:-|n\/?a|null|undefined|contact|designer|dear)$/i;

/**
 * Resolve an uploaded or CRM contact name, falling back to "Dear" when no name is present.
 */
export function resolveRecipientGreetingName(rawName?: string | null): {
  displayName: string;
  hasCustomName: boolean;
} {
  const cleaned = String(rawName ?? '').trim();
  if (!cleaned || PLACEHOLDER_NAME_REGEX.test(cleaned)) {
    return { displayName: DEFAULT_FALLBACK_GREETING_NAME, hasCustomName: false };
  }
  return { displayName: cleaned, hasCustomName: true };
}

/**
 * Substitute {{name}}, {{course}}, and {{phone}} tokens, preventing "Dear Dear" when name is absent.
 */
export function resolveCampaignMessageTokens(
  template: string,
  recipient: {
    recipientName?: string | null;
    phoneNumber: string;
    courseTitle?: string;
  }
): string {
  const { displayName, hasCustomName } = resolveRecipientGreetingName(recipient.recipientName);
  let output = template;

  if (!hasCustomName) {
    output = output.replace(/\bDear\s+\{\{\s*name\s*\}\}/gi, DEFAULT_FALLBACK_GREETING_NAME);
  }

  return output
    .replace(/\{\{\s*name\s*\}\}/gi, displayName)
    .replace(/\{\{\s*course\s*\}\}/gi, recipient.courseTitle || '2NOMADS Program')
    .replace(/\{\{\s*phone\s*\}\}/gi, `+${recipient.phoneNumber}`);
}

/**
 * Orchestrates bulk WhatsApp campaigns, CRM audience targeting, delivery syncing, and 2-way inbox threads.
 */
export class WhatsAppCampaignService {
  private normalizeCustomRecipients(list: CustomRecipientInput[]): AudienceRecipientCandidate[] {
    const candidates: AudienceRecipientCandidate[] = [];
    for (const item of list) {
      const phone = whatsappService.normalizePhoneNumber(item.phone || '');
      if (phone.length < 10) continue;
      const { displayName, hasCustomName } = resolveRecipientGreetingName(item.name);
      candidates.push({
        recipientName: displayName,
        hasCustomName,
        phoneNumber: phone,
        sourceType: 'custom',
        sourceId: null,
      });
    }
    return candidates;
  }

  private parseCustomNumbers(rawText: string): AudienceRecipientCandidate[] {
    const candidates: AudienceRecipientCandidate[] = [];
    const lines = rawText
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter(Boolean);

    for (const line of lines) {
      // Support "Name, +919876543210", "Name | 9876543210", or comma-separated numbers
      const delimiterMatch = line.match(/^([^,;|]+)[,;|]\s*([+\d\s()-]{8,})$/);
      if (delimiterMatch) {
        const phone = whatsappService.normalizePhoneNumber(delimiterMatch[2]);
        if (phone.length >= 10) {
          const { displayName, hasCustomName } = resolveRecipientGreetingName(delimiterMatch[1]);
          candidates.push({
            recipientName: displayName,
            hasCustomName,
            phoneNumber: phone,
            sourceType: 'custom',
            sourceId: null,
          });
        }
        continue;
      }

      const tokens = line.split(/[,;]+/).map((t) => t.trim()).filter(Boolean);
      for (const token of tokens) {
        const phone = whatsappService.normalizePhoneNumber(token);
        if (phone.length >= 10) {
          candidates.push({
            recipientName: DEFAULT_FALLBACK_GREETING_NAME,
            hasCustomName: false,
            phoneNumber: phone,
            sourceType: 'custom',
            sourceId: null,
          });
        }
      }
    }

    return candidates;
  }

  /**
   * Resolve deduplicated target contacts from Students, Inquiries, or custom numbers.
   */
  async previewAudience(input: AudiencePreviewInput): Promise<{
    total: number;
    recipients: AudienceRecipientCandidate[];
  }> {
    const byPhone = new Map<string, AudienceRecipientCandidate>();
    const filters = input.audienceFilters || {};

    const addCandidate = (c: AudienceRecipientCandidate) => {
      if (c.phoneNumber.length < 10) return;
      if (!byPhone.has(c.phoneNumber)) {
        byPhone.set(c.phoneNumber, c);
      }
    };

    if (input.audienceSource === 'students' || input.audienceSource === 'all_crm') {
      const where: any = {};
      if (filters.studentStatus) where.status = filters.studentStatus;
      if (filters.courseId) where.courseId = filters.courseId;

      const students = await Student.findAll({
        where,
        include: [{ model: Course, as: 'course', attributes: ['id', 'title'] }],
        order: [['createdAt', 'DESC']],
      });

      for (const s of students) {
        const rawPhone = s.whatsappNumber || s.phone;
        if (!rawPhone) continue;
        const phone = whatsappService.normalizePhoneNumber(rawPhone);
        addCandidate({
          recipientName: s.fullName,
          phoneNumber: phone,
          sourceType: 'student',
          sourceId: s.id,
          courseTitle: s.course?.title,
        });
      }
    }

    if (input.audienceSource === 'inquiries' || input.audienceSource === 'all_crm') {
      const where: any = {};
      if (filters.inquiryType) where.type = filters.inquiryType;
      if (filters.inquiryStatus) where.status = filters.inquiryStatus;

      const inquiries = await Inquiry.findAll({
        where,
        order: [['createdAt', 'DESC']],
      });

      for (const inq of inquiries) {
        if (!inq.phone) continue;
        const phone = whatsappService.normalizePhoneNumber(inq.phone);
        addCandidate({
          recipientName: inq.name,
          phoneNumber: phone,
          sourceType: 'inquiry',
          sourceId: inq.id,
        });
      }
    }

    if (input.audienceSource === 'custom_numbers') {
      if (Array.isArray(input.customRecipients) && input.customRecipients.length > 0) {
        for (const c of this.normalizeCustomRecipients(input.customRecipients)) {
          addCandidate(c);
        }
      } else if (input.customNumbersText) {
        for (const c of this.parseCustomNumbers(input.customNumbersText)) {
          addCandidate(c);
        }
      }
    }

    const recipients = Array.from(byPhone.values());
    return { total: recipients.length, recipients };
  }

  private resolveTokens(template: string, recipient: {
    recipientName?: string | null;
    phoneNumber: string;
    courseTitle?: string;
  }): string {
    return resolveCampaignMessageTokens(template, recipient);
  }

  async createCampaign(
    input: CreateCampaignInput,
    createdBy?: string
  ): Promise<WhatsAppCampaign> {
    if (input.messageMode === 'template' && !input.templateName) {
      throw new BadRequestError('Template name is required when messageMode is "template"');
    }
    if (input.messageMode === 'text' && (!input.messageBody || !input.messageBody.trim())) {
      throw new BadRequestError('Message body is required when messageMode is "text"');
    }

    const audience = await this.previewAudience(input);
    if (audience.total === 0) {
      throw new BadRequestError('No valid WhatsApp phone numbers matched the selected audience');
    }

    const launchNow = input.launchNow !== false;

    const campaign = await sequelize.transaction(async (t) => {
      const created = await WhatsAppCampaign.create(
        {
          name: input.name,
          description: input.description || null,
          audienceSource: input.audienceSource,
          audienceFilters: {
            ...(input.audienceFilters || {}),
            ...(input.headerImageUrl ? { headerImageUrl: input.headerImageUrl } : {}),
          },
          messageMode: input.messageMode,
          templateName: input.templateName || null,
          languageCode: input.languageCode || 'en',
          templateParams: input.templateParams || [],
          messageBody: input.messageBody || null,
          status: launchNow ? 'running' : 'draft',
          totalRecipients: audience.total,
          createdBy: createdBy || 'Admin',
          launchedAt: launchNow ? new Date() : null,
        },
        { transaction: t }
      );

      await WhatsAppCampaignRecipient.bulkCreate(
        audience.recipients.map((r) => ({
          campaignId: created.id,
          recipientName: r.recipientName,
          phoneNumber: r.phoneNumber,
          sourceType: r.sourceType,
          sourceId: r.sourceId,
          resolvedParams: (input.templateParams || []).map((p) =>
            this.resolveTokens(p, {
              recipientName: r.recipientName,
              phoneNumber: r.phoneNumber,
              courseTitle: r.courseTitle,
            })
          ),
          status: 'pending' as WaCampaignRecipientStatus,
        })),
        { transaction: t }
      );

      return created;
    });

    if (launchNow) {
      setImmediate(() => {
        this.dispatchCampaign(campaign.id, false).catch((err) => {
          console.error(`❌ [WhatsAppCampaign] Background dispatch error for ${campaign.id}:`, err);
        });
      });
    }

    return campaign;
  }

  async launchOrRetryCampaign(
    campaignId: string,
    retryFailedOnly = false
  ): Promise<WhatsAppCampaign> {
    const campaign = await WhatsAppCampaign.findByPk(campaignId);
    if (!campaign) {
      throw new NotFoundError(`Campaign "${campaignId}" was not found`);
    }
    if (campaign.status === 'running') {
      return campaign;
    }

    await campaign.update({
      status: 'running',
      launchedAt: campaign.launchedAt || new Date(),
      completedAt: null,
    });

    setImmediate(() => {
      this.dispatchCampaign(campaign.id, retryFailedOnly).catch((err) => {
        console.error(`❌ [WhatsAppCampaign] Dispatch failed for ${campaign.id}:`, err);
      });
    });

    return campaign;
  }

  private async dispatchCampaign(campaignId: string, retryFailedOnly: boolean): Promise<void> {
    const campaign = await WhatsAppCampaign.findByPk(campaignId);
    if (!campaign) return;

    const targetStatuses: WaCampaignRecipientStatus[] = retryFailedOnly
      ? ['failed', 'pending']
      : ['pending'];

    const recipients = await WhatsAppCampaignRecipient.findAll({
      where: {
        campaignId,
        status: { [Op.in]: targetStatuses },
      },
      order: [['createdAt', 'ASC']],
    });

    for (const recipient of recipients) {
      try {
        let sendResult;
        let renderedBody = '';
        const headerImageUrl =
          typeof campaign.audienceFilters?.headerImageUrl === 'string'
            ? campaign.audienceFilters.headerImageUrl
            : undefined;

        if (campaign.messageMode === 'template') {
          const params = Array.isArray(recipient.resolvedParams) ? recipient.resolvedParams : [];
          sendResult = await whatsappService.sendTemplateMessage(
            recipient.phoneNumber,
            campaign.templateName!,
            params,
            campaign.languageCode || 'en',
            { headerImageUrl }
          );
          renderedBody = campaign.messageBody
            ? this.resolveTokens(campaign.messageBody, recipient)
            : `[Template: ${campaign.templateName}] ${params.join(' | ')}`.trim();
        } else {
          renderedBody = this.resolveTokens(campaign.messageBody || '', recipient);
          sendResult = await whatsappService.sendTextMessage(recipient.phoneNumber, renderedBody);
        }

        const now = new Date();
        await recipient.update({
          status: sendResult.success ? 'sent' : 'failed',
          waMessageId: sendResult.messageId || null,
          errorMessage: sendResult.error || null,
          sentAt: now,
        });

        await WhatsAppMessage.create({
          waMessageId: sendResult.messageId || null,
          phoneNumber: recipient.phoneNumber,
          contactName: recipient.recipientName,
          direction: 'outbound',
          messageType: campaign.messageMode === 'template' ? 'template' : 'text',
          body: renderedBody,
          templateName: campaign.templateName || null,
          campaignId: campaign.id,
          isAiGenerated: false,
          status: sendResult.success ? 'sent' : 'failed',
          errorMessage: sendResult.error || null,
          metadata: headerImageUrl
            ? { campaignName: campaign.name, headerImageUrl }
            : { campaignName: campaign.name },
          timestamp: now,
        });
      } catch (err: any) {
        await recipient.update({
          status: 'failed',
          errorMessage: err.message || 'Campaign dispatch exception',
          sentAt: new Date(),
        });
      }

      await sleep(100);
    }

    await this.recomputeCampaignCounters(campaignId, true);
  }

  async recomputeCampaignCounters(campaignId: string, markComplete = false): Promise<void> {
    const campaign = await WhatsAppCampaign.findByPk(campaignId);
    if (!campaign) return;

    const recipients = await WhatsAppCampaignRecipient.findAll({
      where: { campaignId },
      attributes: ['status'],
    });

    let sentCount = 0;
    let deliveredCount = 0;
    let readCount = 0;
    let failedCount = 0;
    let pendingCount = 0;

    for (const r of recipients) {
      if (r.status === 'sent') {
        sentCount += 1;
      } else if (r.status === 'delivered') {
        sentCount += 1;
        deliveredCount += 1;
      } else if (r.status === 'read') {
        sentCount += 1;
        deliveredCount += 1;
        readCount += 1;
      } else if (r.status === 'failed') {
        failedCount += 1;
      } else {
        pendingCount += 1;
      }
    }

    let nextStatus: WaCampaignStatus = campaign.status;
    if (markComplete || (campaign.status === 'running' && pendingCount === 0)) {
      if (sentCount === 0 && failedCount > 0) {
        nextStatus = 'failed';
      } else if (failedCount > 0 && sentCount > 0) {
        nextStatus = 'partial';
      } else {
        nextStatus = 'completed';
      }
    }

    await campaign.update({
      totalRecipients: recipients.length,
      sentCount,
      deliveredCount,
      readCount,
      failedCount,
      status: nextStatus,
      completedAt:
        nextStatus === 'completed' || nextStatus === 'partial' || nextStatus === 'failed'
          ? campaign.completedAt || new Date()
          : null,
    });
  }

  /**
   * Update message and campaign recipient status when Meta posts a delivery webhook.
   */
  async syncStatusFromWebhook(
    waMessageId: string,
    incomingStatus: string,
    errorMessage?: string | null
  ): Promise<void> {
    if (!waMessageId) return;
    const normalizedStatus = incomingStatus.toLowerCase();
    if (!['sent', 'delivered', 'read', 'failed'].includes(normalizedStatus)) return;

    const msg = await WhatsAppMessage.findOne({ where: { waMessageId } });
    if (msg) {
      const currentRank = STATUS_RANK[msg.status] ?? 0;
      const nextRank = STATUS_RANK[normalizedStatus] ?? 0;
      if (nextRank >= currentRank || normalizedStatus === 'failed') {
        await msg.update({
          status: normalizedStatus as any,
          errorMessage: errorMessage || msg.errorMessage,
        });
      }
    }

    const recipient = await WhatsAppCampaignRecipient.findOne({ where: { waMessageId } });
    if (recipient) {
      const currentRank = STATUS_RANK[recipient.status] ?? 0;
      const nextRank = STATUS_RANK[normalizedStatus] ?? 0;
      if (nextRank >= currentRank || normalizedStatus === 'failed') {
        await recipient.update({
          status: normalizedStatus as WaCampaignRecipientStatus,
          errorMessage: errorMessage || recipient.errorMessage,
        });
        await this.recomputeCampaignCounters(recipient.campaignId, false);
      }
    }
  }

  async listCampaigns(page = 1, limit = 20) {
    const offset = (page - 1) * limit;
    const { rows, count } = await WhatsAppCampaign.findAndCountAll({
      order: [['createdAt', 'DESC']],
      limit,
      offset,
    });

    return {
      data: rows,
      total: count,
      page,
      limit,
      totalPages: Math.ceil(count / limit),
    };
  }

  async getCampaignDetails(campaignId: string) {
    const campaign = await WhatsAppCampaign.findByPk(campaignId);
    if (!campaign) {
      throw new NotFoundError(`Campaign "${campaignId}" was not found`);
    }

    const recipients = await WhatsAppCampaignRecipient.findAll({
      where: { campaignId },
      order: [['createdAt', 'ASC']],
    });

    return { campaign, recipients };
  }

  private async buildCrmPhoneLookup(): Promise<
    Map<string, { type: 'student' | 'inquiry'; id: string; name: string; detail?: string }>
  > {
    const lookup = new Map<
      string,
      { type: 'student' | 'inquiry'; id: string; name: string; detail?: string }
    >();

    const [students, inquiries] = await Promise.all([
      Student.findAll({
        include: [{ model: Course, as: 'course', attributes: ['title'] }],
        order: [['createdAt', 'DESC']],
      }),
      Inquiry.findAll({ order: [['createdAt', 'DESC']] }),
    ]);

    for (const s of students) {
      const phone = whatsappService.normalizePhoneNumber(s.whatsappNumber || s.phone || '');
      if (phone.length >= 10 && !lookup.has(phone)) {
        lookup.set(phone, {
          type: 'student',
          id: s.id,
          name: s.fullName,
          detail: s.course?.title || `Student (${s.status})`,
        });
      }
    }

    for (const inq of inquiries) {
      const phone = whatsappService.normalizePhoneNumber(inq.phone || '');
      if (phone.length >= 10 && !lookup.has(phone)) {
        lookup.set(phone, {
          type: 'inquiry',
          id: inq.id,
          name: inq.name,
          detail: inq.type === 'studio_project' ? 'Studio OEM Inquiry' : 'Academy Inquiry',
        });
      }
    }

    return lookup;
  }

  /**
   * List grouped 2-way WhatsApp conversations ordered by most recent message.
   */
  async listConversations(search?: string) {
    const [messages, crmLookup, botConfig] = await Promise.all([
      WhatsAppMessage.findAll({
        order: [['timestamp', 'DESC']],
        limit: 1000,
      }),
      this.buildCrmPhoneLookup(),
      whatsappBotService.getOrCreateConfig(),
    ]);

    const pausedSet = new Set(Array.isArray(botConfig.pausedPhones) ? botConfig.pausedPhones : []);
    const threads = new Map<string, any>();

    for (const m of messages) {
      if (!threads.has(m.phoneNumber)) {
        const crm = crmLookup.get(m.phoneNumber);
        threads.set(m.phoneNumber, {
          phoneNumber: m.phoneNumber,
          contactName: m.contactName || crm?.name || `+${m.phoneNumber}`,
          crmType: crm?.type || null,
          crmDetail: crm?.detail || null,
          lastMessage: m.body,
          lastDirection: m.direction,
          lastStatus: m.status,
          lastIsAi: m.isAiGenerated,
          lastTimestamp: m.timestamp,
          messageCount: 1,
          isAiPaused: pausedSet.has(m.phoneNumber),
        });
      } else {
        const t = threads.get(m.phoneNumber);
        t.messageCount += 1;
        if (m.contactName && t.contactName.startsWith('+')) {
          t.contactName = m.contactName;
        }
      }
    }

    let list = Array.from(threads.values());
    if (search && search.trim()) {
      const q = search.trim().toLowerCase();
      list = list.filter(
        (t) =>
          t.phoneNumber.includes(q) ||
          t.contactName.toLowerCase().includes(q) ||
          t.lastMessage.toLowerCase().includes(q)
      );
    }

    return list;
  }

  async getConversationThread(rawPhone: string) {
    const phone = whatsappService.normalizePhoneNumber(rawPhone);
    const [messages, crmLookup, isAiPaused] = await Promise.all([
      WhatsAppMessage.findAll({
        where: { phoneNumber: phone },
        order: [['timestamp', 'ASC']],
        limit: 250,
      }),
      this.buildCrmPhoneLookup(),
      whatsappBotService.isPhonePaused(phone),
    ]);

    const crm = crmLookup.get(phone);
    const knownName =
      messages.find((m) => m.contactName)?.contactName || crm?.name || `+${phone}`;

    return {
      phoneNumber: phone,
      contactName: knownName,
      crmType: crm?.type || null,
      crmDetail: crm?.detail || null,
      isAiPaused,
      messages,
    };
  }

  async sendConversationMessage(
    rawPhone: string,
    input: {
      mode: 'text' | 'template';
      message?: string;
      templateName?: string;
      languageCode?: string;
      templateParams?: string[];
      headerImageUrl?: string;
      contactName?: string;
    }
  ): Promise<WhatsAppMessage> {
    const phone = whatsappService.normalizePhoneNumber(rawPhone);

    let sendRes;
    let bodyText = '';

    if (input.mode === 'template') {
      if (!input.templateName) {
        throw new BadRequestError('templateName is required for template messages');
      }
      const params = input.templateParams || [];
      sendRes = await whatsappService.sendTemplateMessage(
        phone,
        input.templateName,
        params,
        input.languageCode || 'en',
        { headerImageUrl: input.headerImageUrl }
      );
      bodyText = `[Template: ${input.templateName}] ${params.join(' | ')}`.trim();
    } else {
      if (!input.message || !input.message.trim()) {
        throw new BadRequestError('message text is required');
      }
      bodyText = input.message.trim();
      sendRes = await whatsappService.sendTextMessage(phone, bodyText);
    }

    const record = await WhatsAppMessage.create({
      waMessageId: sendRes.messageId || null,
      phoneNumber: phone,
      contactName: input.contactName || null,
      direction: 'outbound',
      messageType: input.mode,
      body: bodyText,
      templateName: input.templateName || null,
      isAiGenerated: false,
      status: sendRes.success ? 'sent' : 'failed',
      errorMessage: sendRes.error || null,
      metadata: input.headerImageUrl ? { headerImageUrl: input.headerImageUrl } : {},
      timestamp: new Date(),
    });

    return record;
  }

  async getHubStats() {
    const [
      totalCampaigns,
      totalMessages,
      inboundMessages,
      aiReplies,
      sentCampaignDeliveries,
      deliveredCampaignCount,
      readCampaignCount,
    ] = await Promise.all([
      WhatsAppCampaign.count(),
      WhatsAppMessage.count(),
      WhatsAppMessage.count({ where: { direction: 'inbound' } }),
      WhatsAppMessage.count({ where: { direction: 'outbound', isAiGenerated: true } }),
      WhatsAppCampaignRecipient.count({
        where: { status: { [Op.in]: ['sent', 'delivered', 'read'] } },
      }),
      WhatsAppCampaignRecipient.count({
        where: { status: { [Op.in]: ['delivered', 'read'] } },
      }),
      WhatsAppCampaignRecipient.count({ where: { status: 'read' } }),
    ]);

    const distinctThreads = await WhatsAppMessage.count({
      distinct: true,
      col: 'phone_number',
    });

    return {
      totalCampaigns,
      totalMessages,
      inboundMessages,
      aiReplies,
      distinctThreads,
      sentCampaignDeliveries,
      deliveredCampaignCount,
      readCampaignCount,
    };
  }
}

export const whatsappCampaignService = new WhatsAppCampaignService();
