import express, { Router } from 'express';
import { whatsappAdminController } from '../controllers/whatsapp-admin.controller';
import { validateBody } from '../middlewares/validation.middleware';
import {
  audiencePreviewSchema,
  createCampaignSchema,
  createMetaTemplateSchema,
  quickTestSendSchema,
  sendConversationReplySchema,
  testBotReplySchema,
  updateBotConfigSchema,
  uploadWhatsAppMediaSchema,
  upsertWhatsAppContactSchema,
  updateAutomationRuleSchema,
  createWhatsAppFormSchema,
} from '../validations/whatsapp-admin.validation';

const router = Router();

// Account status & quick test
router.get('/status', (req, res, next) => whatsappAdminController.getStatus(req, res, next));
router.post('/test-send', validateBody(quickTestSendSchema), (req, res, next) =>
  whatsappAdminController.testSend(req, res, next)
);

// Meta Message Templates
router.get('/templates', (req, res, next) => whatsappAdminController.listTemplates(req, res, next));
router.post('/templates', validateBody(createMetaTemplateSchema), (req, res, next) =>
  whatsappAdminController.createTemplate(req, res, next)
);
router.delete('/templates/:name', (req, res, next) =>
  whatsappAdminController.deleteTemplate(req, res, next)
);

// Bulk Campaigns
router.post('/audience-preview', validateBody(audiencePreviewSchema), (req, res, next) =>
  whatsappAdminController.previewAudience(req, res, next)
);
router.get('/campaigns', (req, res, next) => whatsappAdminController.listCampaigns(req, res, next));
router.post('/campaigns', validateBody(createCampaignSchema), (req, res, next) =>
  whatsappAdminController.createCampaign(req, res, next)
);
router.get('/campaigns/:id', (req, res, next) =>
  whatsappAdminController.getCampaignDetails(req, res, next)
);
router.post('/campaigns/:id/launch', (req, res, next) =>
  whatsappAdminController.launchCampaign(req, res, next)
);

// 2-Way Live Inbox
router.post(
  '/media/upload',
  express.json({ limit: '24mb' }),
  validateBody(uploadWhatsAppMediaSchema),
  (req, res, next) => whatsappAdminController.uploadMedia(req, res, next)
);
router.get('/conversations', (req, res, next) =>
  whatsappAdminController.listConversations(req, res, next)
);
router.get('/conversations/:phone/messages', (req, res, next) =>
  whatsappAdminController.getConversationThread(req, res, next)
);
router.post(
  '/conversations/:phone/send',
  validateBody(sendConversationReplySchema),
  (req, res, next) => whatsappAdminController.sendConversationReply(req, res, next)
);
router.patch('/conversations/:phone/ai-pause', (req, res, next) =>
  whatsappAdminController.toggleConversationAiPause(req, res, next)
);

// Contacts directory
router.get('/contacts', (req, res, next) => whatsappAdminController.listContacts(req, res, next));
router.put('/contacts/:phone', validateBody(upsertWhatsAppContactSchema), (req, res, next) =>
  whatsappAdminController.upsertContact(req, res, next)
);

// Event-driven Automations
router.get('/automations', (req, res, next) => whatsappAdminController.listAutomations(req, res, next));
router.put('/automations/:eventKey', validateBody(updateAutomationRuleSchema), (req, res, next) =>
  whatsappAdminController.updateAutomation(req, res, next)
);

// Forms & WhatsApp Flows
router.get('/forms', (req, res, next) => whatsappAdminController.listForms(req, res, next));
router.post('/forms', validateBody(createWhatsAppFormSchema), (req, res, next) =>
  whatsappAdminController.createForm(req, res, next)
);
router.put('/forms/:id', (req, res, next) => whatsappAdminController.updateForm(req, res, next));
router.get('/forms/:id/submissions', (req, res, next) =>
  whatsappAdminController.listFormSubmissions(req, res, next)
);

// Reports & Analytics
router.get('/reports', (req, res, next) => whatsappAdminController.getReports(req, res, next));

// AI Chatbot Configuration & Simulator
router.get('/bot-config', (req, res, next) =>
  whatsappAdminController.getBotConfig(req, res, next)
);
router.put('/bot-config', validateBody(updateBotConfigSchema), (req, res, next) =>
  whatsappAdminController.updateBotConfig(req, res, next)
);
router.post('/bot-config/test', validateBody(testBotReplySchema), (req, res, next) =>
  whatsappAdminController.testBotReply(req, res, next)
);

export const whatsappAdminRoutes = router;
