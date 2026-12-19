import { Request, Response, NextFunction } from 'express';
import { MetaTemplateComponentInput, whatsappService } from '../services/whatsapp.service';
import { whatsappBotService } from '../services/whatsapp-bot.service';
import { whatsappCampaignService } from '../services/whatsapp-campaign.service';
import { activityLogService } from '../services/activity-log.service';
import { BadRequestError } from '../utils/errors';

export class WhatsAppAdminController {
  async getStatus(_req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const [meta, stats, botConfig] = await Promise.all([
        whatsappService.getMetaAccountOverview(),
        whatsappCampaignService.getHubStats(),
        whatsappBotService.getPublicConfig(),
      ]);

      res.status(200).json({
        success: true,
        data: { meta, stats, botConfig },
      });
    } catch (error) {
      next(error);
    }
  }

  async testSend(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const record = await whatsappCampaignService.sendConversationMessage(
        req.body.phoneNumber,
        req.body
      );

      await activityLogService.recordFromRequest(req, {
        action: 'create',
        entityType: 'whatsapp_message',
        entityId: record.id,
        status: record.status !== 'failed' ? 'success' : 'failed',
        summary: `WhatsApp quick test sent to +${record.phoneNumber}`,
        metadata: { mode: req.body.mode, templateName: req.body.templateName || null, error: record.errorMessage || null },
      });

      res.status(200).json({
        success: record.status !== 'failed',
        message:
          record.status !== 'failed'
            ? 'WhatsApp test message sent successfully'
            : record.errorMessage || 'Failed to send WhatsApp message',
        data: record,
      });
    } catch (error) {
      next(error);
    }
  }

  async listTemplates(_req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const result = await whatsappService.listTemplates();
      res.status(200).json({
        success: !result.error,
        message: result.error,
        data: result.templates,
      });
    } catch (error) {
      next(error);
    }
  }

  async createTemplate(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const { name, category, language, headerText, bodyText, bodyExamples, footerText, buttonText, buttonUrl } =
        req.body;

      const components: MetaTemplateComponentInput[] = [];
      if (headerText) {
        components.push({ type: 'HEADER', format: 'TEXT', text: headerText });
      }

      const bodyComponent: MetaTemplateComponentInput = {
        type: 'BODY',
        text: bodyText,
      };
      if (Array.isArray(bodyExamples) && bodyExamples.length > 0) {
        bodyComponent.example = { body_text: [bodyExamples] };
      }
      components.push(bodyComponent);

      if (footerText) {
        components.push({ type: 'FOOTER', text: footerText });
      }
      if (buttonText && buttonUrl) {
        components.push({
          type: 'BUTTONS',
          buttons: [{ type: 'URL', text: buttonText, url: buttonUrl }],
        });
      } else if (buttonText) {
        components.push({
          type: 'BUTTONS',
          buttons: [{ type: 'QUICK_REPLY', text: buttonText }],
        });
      }

      const result = await whatsappService.createTemplate({
        name,
        category,
        language,
        components,
      });

      if (!result.ok) {
        throw new BadRequestError(result.error || 'Meta rejected template submission');
      }

      await activityLogService.recordFromRequest(req, {
        action: 'create',
        entityType: 'whatsapp_template',
        entityId: name,
        summary: `Created WhatsApp template: ${name}`,
        metadata: { category, language },
      });

      res.status(201).json({
        success: true,
        message: 'Template submitted to Meta for approval',
        data: result.data,
      });
    } catch (error) {
      next(error);
    }
  }

  async deleteTemplate(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const { name } = req.params;
      const result = await whatsappService.deleteTemplate(name);
      if (!result.ok) {
        throw new BadRequestError(result.error || 'Failed to delete template on Meta');
      }

      await activityLogService.recordFromRequest(req, {
        action: 'delete',
        entityType: 'whatsapp_template',
        entityId: name,
        summary: `Deleted WhatsApp template: ${name}`,
      });

      res.status(200).json({
        success: true,
        message: `Template "${name}" deleted from Meta`,
      });
    } catch (error) {
      next(error);
    }
  }

  async previewAudience(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const preview = await whatsappCampaignService.previewAudience(req.body);
      res.status(200).json({
        success: true,
        data: preview,
      });
    } catch (error) {
      next(error);
    }
  }

  async listCampaigns(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const page = Number(req.query.page || 1);
      const limit = Number(req.query.limit || 20);
      const result = await whatsappCampaignService.listCampaigns(page, limit);
      res.status(200).json({
        success: true,
        data: result.data,
        pagination: {
          total: result.total,
          page: result.page,
          limit: result.limit,
          totalPages: result.totalPages,
        },
      });
    } catch (error) {
      next(error);
    }
  }

  async createCampaign(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const campaign = await whatsappCampaignService.createCampaign(
        req.body,
        req.admin?.name || req.admin?.email || 'Admin'
      );

      await activityLogService.recordFromRequest(req, {
        action: 'create',
        entityType: 'whatsapp_campaign',
        entityId: campaign.id,
        summary: `Created WhatsApp campaign: ${campaign.name} (${campaign.totalRecipients} contacts)`,
        metadata: {
          audienceSource: campaign.audienceSource,
          messageMode: campaign.messageMode,
          status: campaign.status,
          totalRecipients: campaign.totalRecipients,
        },
      });

      res.status(201).json({
        success: true,
        message:
          campaign.status === 'running'
            ? `Bulk campaign "${campaign.name}" launched for ${campaign.totalRecipients} recipients`
            : `Campaign "${campaign.name}" saved as draft`,
        data: campaign,
      });
    } catch (error) {
      next(error);
    }
  }

  async getCampaignDetails(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const details = await whatsappCampaignService.getCampaignDetails(req.params.id);
      res.status(200).json({
        success: true,
        data: details,
      });
    } catch (error) {
      next(error);
    }
  }

  async launchCampaign(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const retryFailed = Boolean(req.body?.retryFailed);
      const campaign = await whatsappCampaignService.launchOrRetryCampaign(
        req.params.id,
        retryFailed
      );

      await activityLogService.recordFromRequest(req, {
        action: 'update',
        entityType: 'whatsapp_campaign',
        entityId: campaign.id,
        summary: retryFailed
          ? `Retried failed recipients for campaign: ${campaign.name}`
          : `Launched WhatsApp campaign: ${campaign.name}`,
        metadata: { retryFailed, status: campaign.status },
      });

      res.status(200).json({
        success: true,
        message: retryFailed
          ? 'Retrying failed campaign recipients'
          : 'Campaign launched',
        data: campaign,
      });
    } catch (error) {
      next(error);
    }
  }

  async listConversations(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const search = typeof req.query.search === 'string' ? req.query.search : undefined;
      const conversations = await whatsappCampaignService.listConversations(search);
      res.status(200).json({
        success: true,
        data: conversations,
      });
    } catch (error) {
      next(error);
    }
  }

  async getConversationThread(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const thread = await whatsappCampaignService.getConversationThread(req.params.phone);
      res.status(200).json({
        success: true,
        data: thread,
      });
    } catch (error) {
      next(error);
    }
  }

  async sendConversationReply(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const message = await whatsappCampaignService.sendConversationMessage(
        req.params.phone,
        req.body
      );

      await activityLogService.recordFromRequest(req, {
        action: 'create',
        entityType: 'whatsapp_message',
        entityId: message.id,
        status: message.status !== 'failed' ? 'success' : 'failed',
        summary: `Sent WhatsApp inbox reply to +${message.phoneNumber}`,
        metadata: { mode: req.body.mode, templateName: req.body.templateName || null, error: message.errorMessage || null },
      });

      res.status(200).json({
        success: message.status !== 'failed',
        message:
          message.status !== 'failed'
            ? 'Reply sent'
            : message.errorMessage || 'Failed to send reply',
        data: message,
      });
    } catch (error) {
      next(error);
    }
  }

  async toggleConversationAiPause(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const paused = Boolean(req.body?.paused);
      const pausedPhones = await whatsappBotService.setPhonePaused(req.params.phone, paused);

      await activityLogService.recordFromRequest(req, {
        action: 'update',
        entityType: 'whatsapp_bot',
        entityId: req.params.phone,
        summary: `${paused ? 'Paused' : 'Resumed'} AI auto-reply for +${req.params.phone}`,
        metadata: { paused },
      });

      res.status(200).json({
        success: true,
        message: paused
          ? 'AI auto-reply paused for this conversation'
          : 'AI auto-reply resumed for this conversation',
        data: { paused, pausedPhones },
      });
    } catch (error) {
      next(error);
    }
  }

  async getBotConfig(_req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const config = await whatsappBotService.getPublicConfig();
      res.status(200).json({
        success: true,
        data: config,
      });
    } catch (error) {
      next(error);
    }
  }

  async updateBotConfig(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const config = await whatsappBotService.updateConfig(req.body);

      await activityLogService.recordFromRequest(req, {
        action: 'update',
        entityType: 'whatsapp_bot',
        entityId: config.id,
        summary: 'Updated WhatsApp AI chatbot settings',
        metadata: {
          isEnabled: config.isEnabled,
          provider: config.provider,
          updatedFields: Object.keys(req.body || {}).filter((k) => k !== 'apiKey'),
        },
      });

      res.status(200).json({
        success: true,
        message: 'AI Chatbot settings saved',
        data: config,
      });
    } catch (error) {
      next(error);
    }
  }

  async testBotReply(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const result = await whatsappBotService.generateReply(req.body.message, {
        historyOverride: req.body.history,
        configOverride: req.body.configOverride,
      });
      res.status(200).json({
        success: true,
        data: result,
      });
    } catch (error) {
      next(error);
    }
  }
}

export const whatsappAdminController = new WhatsAppAdminController();
