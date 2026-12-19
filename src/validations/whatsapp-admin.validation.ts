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
});

export const sendConversationReplySchema = z.object({
  mode: z.enum(['text', 'template']).default('text'),
  message: z.string().trim().optional(),
  templateName: z.string().trim().optional(),
  languageCode: z.string().trim().default('en'),
  templateParams: z.array(z.string()).default([]),
  headerImageUrl: z.string().trim().optional(),
  contactName: z.string().trim().optional(),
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
