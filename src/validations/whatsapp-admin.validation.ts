import { z } from 'zod';

export const customRecipientSchema = z.object({
  name: z.string().trim().max(255).optional().nullable(),
  phone: z.string().trim().min(5, 'Phone number is required').max(64),
});

export const audiencePreviewSchema = z.object({
  audienceSource: z.enum(['students', 'inquiries', 'all_crm', 'custom_numbers']),
  audienceFilters: z
    .object({
      studentStatus: z.string().optional(),
      courseId: z.string().optional(),
      inquiryType: z.string().optional(),
      inquiryStatus: z.string().optional(),
    })
    .optional(),
  customRecipients: z.array(customRecipientSchema).max(10000).optional(),
  customNumbersText: z.string().optional(),
});

export const createCampaignSchema = audiencePreviewSchema.extend({
  name: z.string().trim().min(2, 'Campaign name must be at least 2 characters'),
  description: z.string().trim().optional(),
  messageMode: z.enum(['template', 'text']),
  templateName: z.string().trim().optional(),
  languageCode: z.string().trim().default('en'),
  templateParams: z.array(z.string()).default([]),
  headerImageUrl: z.string().trim().optional(),
  messageBody: z.string().trim().optional(),
  launchNow: z.boolean().default(true),
  scheduledAt: z.string().trim().optional().nullable(),
});

export const upsertWhatsAppContactSchema = z.object({
  name: z.string().trim().max(255).optional().nullable(),
  tags: z.array(z.string().trim().max(40)).max(20).optional(),
  notes: z.string().trim().max(2000).optional().nullable(),
  optedOut: z.boolean().optional(),
});

export const updateAutomationRuleSchema = z.object({
  isEnabled: z.boolean().optional(),
  templateName: z.string().trim().max(128).optional().nullable(),
  messageBody: z.string().trim().min(5).max(2000).optional(),
});

export const sendConversationReplySchema = z.object({
  mode: z
    .enum(['text', 'template', 'media', 'buttons', 'list', 'link_button', 'location', 'contact_card', 'form'])
    .default('text'),
  message: z.string().trim().optional(),
  templateName: z.string().trim().optional(),
  languageCode: z.string().trim().default('en'),
  templateParams: z.array(z.string()).default([]),
  headerImageUrl: z.string().trim().optional(),
  contactName: z.string().trim().optional(),
  // Media mode
  mediaType: z.enum(['image', 'video', 'audio', 'document']).optional(),
  mediaId: z.string().trim().optional(),
  mediaUrl: z.string().trim().optional(),
  fileName: z.string().trim().optional(),
  // Interactive shared header/footer
  headerText: z.string().trim().max(60).optional(),
  footerText: z.string().trim().max(60).optional(),
  // Buttons mode (1-3 quick replies)
  buttons: z
    .array(
      z.object({
        id: z.string().trim().max(256).optional(),
        title: z.string().trim().min(1).max(20),
      })
    )
    .max(3)
    .optional(),
  // List mode
  listButtonText: z.string().trim().max(20).optional(),
  listSectionTitle: z.string().trim().max(24).optional(),
  listRows: z
    .array(
      z.object({
        id: z.string().trim().max(200).optional(),
        title: z.string().trim().min(1).max(24),
        description: z.string().trim().max(72).optional(),
      })
    )
    .max(10)
    .optional(),
  // Link button (CTA URL) mode
  linkButtonText: z.string().trim().max(20).optional(),
  linkUrl: z.string().trim().url().optional(),
  // Location mode
  latitude: z.coerce.number().min(-90).max(90).optional(),
  longitude: z.coerce.number().min(-180).max(180).optional(),
  locationName: z.string().trim().max(120).optional(),
  locationAddress: z.string().trim().max(250).optional(),
  // Contact card mode
  contactCardName: z.string().trim().max(120).optional(),
  contactCardPhone: z.string().trim().max(40).optional(),
  contactCardEmail: z.string().trim().max(120).optional(),
  contactCardOrg: z.string().trim().max(120).optional(),
  // Form / Flow mode
  formId: z.string().trim().optional(),
});

export const createWhatsAppFormSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2)
    .max(120)
    .regex(/^[a-z0-9_]+$/, 'Form slug must use lowercase letters, numbers, and underscores'),
  title: z.string().trim().min(2).max(180),
  description: z.string().trim().min(2).max(1000),
  metaFlowId: z.string().trim().max(128).optional().nullable(),
  ctaText: z.string().trim().min(1).max(40).default('Open Form'),
  targetType: z.enum(['inquiry', 'registration', 'custom']).default('inquiry'),
  fields: z
    .array(
      z.object({
        name: z.string().trim().min(1),
        label: z.string().trim().min(1),
        type: z.enum(['text', 'email', 'phone', 'select', 'textarea']).default('text'),
        required: z.boolean().optional(),
        options: z.array(z.string()).optional(),
      })
    )
    .default([]),
});

export const uploadWhatsAppMediaSchema = z.object({
  fileName: z.string().trim().min(1, 'fileName is required').max(255),
  mimeType: z.string().trim().min(3, 'mimeType is required').max(128),
  dataBase64: z.string().min(1, 'dataBase64 is required'),
});

export const quickTestSendSchema = z.object({
  phoneNumber: z.string().trim().min(10, 'Valid phone number is required'),
  mode: z.enum(['text', 'template']).default('text'),
  message: z.string().trim().optional(),
  templateName: z.string().trim().optional(),
  languageCode: z.string().trim().default('en'),
  templateParams: z.array(z.string()).default([]),
  headerImageUrl: z.string().trim().optional(),
});

export const updateBotConfigSchema = z.object({
  isEnabled: z.boolean().optional(),
  provider: z.enum(['gemini', 'openai', 'rule_based']).optional(),
  apiKey: z.string().optional(),
  clearApiKey: z.boolean().optional(),
  modelName: z.string().trim().min(1).optional(),
  systemPrompt: z.string().trim().min(10).optional(),
  includeCourseCatalog: z.boolean().optional(),
  fallbackMessage: z.string().trim().min(5).optional(),
  maxContextMessages: z.coerce.number().int().min(1).max(30).optional(),
  handoffKeywords: z.array(z.string().trim()).optional(),
  quickReplies: z
    .array(
      z.object({
        label: z.string().optional(),
        keywords: z.array(z.string().trim()).min(1),
        reply: z.string().trim().min(1),
      })
    )
    .optional(),
});

export const testBotReplySchema = z.object({
  message: z.string().trim().min(1, 'Test message is required'),
  history: z
    .array(
      z.object({
        direction: z.enum(['inbound', 'outbound']),
        body: z.string(),
      })
    )
    .optional(),
  configOverride: updateBotConfigSchema.partial().optional(),
});

export const createMetaTemplateSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2)
    .regex(/^[a-z0-9_]+$/, 'Template name must use lowercase letters, numbers, and underscores only'),
  category: z.enum(['UTILITY', 'MARKETING', 'AUTHENTICATION']),
  language: z.string().trim().min(2).default('en'),
  headerText: z.string().trim().max(60).optional(),
  bodyText: z.string().trim().min(5, 'Template body is required'),
  bodyExamples: z.array(z.string()).optional(),
  footerText: z.string().trim().max(60).optional(),
  buttonText: z.string().trim().max(25).optional(),
  buttonUrl: z.string().trim().url().optional(),
});
