import { env } from '../config/env';
import { Course } from '../models/Course';
import {
  WhatsAppBotConfig,
  WaBotProvider,
  WaQuickReplyRule,
} from '../models/WhatsAppBotConfig';
import { WhatsAppMessage } from '../models/WhatsAppMessage';
import { whatsappContactsService } from './whatsapp-contacts.service';
import { isOptOutMessage } from './whatsapp-followup.rules';
import { whatsappService } from './whatsapp.service';

export interface PublicBotConfig {
  id: string;
  isEnabled: boolean;
  provider: WaBotProvider;
  hasApiKey: boolean;
  apiKeyMasked: string | null;
  modelName: string;
  systemPrompt: string;
  includeCourseCatalog: boolean;
  fallbackMessage: string;
  maxContextMessages: number;
  handoffKeywords: string[];
  pausedPhones: string[];
  quickReplies: WaQuickReplyRule[];
  updatedAt?: Date;
}

export interface IncomingWebhookMessage {
  waMessageId?: string;
  phoneNumber: string;
  contactName?: string;
  messageType?: 'text' | 'template' | 'image' | 'document' | 'interactive' | 'system';
  body: string;
  timestamp?: Date;
  rawPayload?: Record<string, any>;
}

export interface BotReplyResult {
  reply: string;
  source: 'gemini' | 'openai' | 'rule_based' | 'handoff' | 'fallback';
  handoffTriggered: boolean;
  error?: string;
}

/**
 * Manages AI Chatbot configuration, rule-based FAQ fallbacks, and live webhook auto-replies.
 */
export class WhatsAppBotService {
  private maskApiKey(key?: string | null): string | null {
    if (!key) return null;
    if (key.length <= 8) return '••••••••';
    return `${key.slice(0, 4)}••••${key.slice(-4)}`;
  }

  async getOrCreateConfig(): Promise<WhatsAppBotConfig> {
    let config = await WhatsAppBotConfig.findOne({ order: [['createdAt', 'ASC']] });
    if (!config) {
      config = await WhatsAppBotConfig.create({});
    }
    return config;
  }

  async getPublicConfig(): Promise<PublicBotConfig> {
    const config = await this.getOrCreateConfig();
    const effectiveKey = this.resolveApiKey(config.provider, config.apiKey);

    return {
      id: config.id,
      isEnabled: config.isEnabled,
      provider: config.provider,
      hasApiKey: Boolean(effectiveKey),
      apiKeyMasked: this.maskApiKey(config.apiKey || effectiveKey),
      modelName: config.modelName,
      systemPrompt: config.systemPrompt,
      includeCourseCatalog: config.includeCourseCatalog,
      fallbackMessage: config.fallbackMessage,
      maxContextMessages: config.maxContextMessages,
      handoffKeywords: Array.isArray(config.handoffKeywords) ? config.handoffKeywords : [],
      pausedPhones: Array.isArray(config.pausedPhones) ? config.pausedPhones : [],
      quickReplies: Array.isArray(config.quickReplies) ? config.quickReplies : [],
      updatedAt: config.updatedAt,
    };
  }

  async updateConfig(input: {
    isEnabled?: boolean;
    provider?: WaBotProvider;
    apiKey?: string;
    clearApiKey?: boolean;
    modelName?: string;
    systemPrompt?: string;
    includeCourseCatalog?: boolean;
    fallbackMessage?: string;
    maxContextMessages?: number;
    handoffKeywords?: string[];
    quickReplies?: WaQuickReplyRule[];
  }): Promise<PublicBotConfig> {
    const config = await this.getOrCreateConfig();

    const updates: Record<string, any> = {};
    if (input.isEnabled !== undefined) updates.isEnabled = input.isEnabled;
    if (input.provider !== undefined) updates.provider = input.provider;
    if (input.clearApiKey) {
      updates.apiKey = null;
    } else if (input.apiKey && input.apiKey.trim().length > 0) {
      updates.apiKey = input.apiKey.trim();
    }
    if (input.modelName !== undefined) updates.modelName = input.modelName;
    if (input.systemPrompt !== undefined) updates.systemPrompt = input.systemPrompt;
    if (input.includeCourseCatalog !== undefined) updates.includeCourseCatalog = input.includeCourseCatalog;
    if (input.fallbackMessage !== undefined) updates.fallbackMessage = input.fallbackMessage;
    if (input.maxContextMessages !== undefined) updates.maxContextMessages = input.maxContextMessages;
    if (input.handoffKeywords !== undefined) updates.handoffKeywords = input.handoffKeywords;
    if (input.quickReplies !== undefined) updates.quickReplies = input.quickReplies;

    await config.update(updates);
    return this.getPublicConfig();
  }

  async setPhonePaused(rawPhone: string, paused: boolean): Promise<string[]> {
    const phone = whatsappService.normalizePhoneNumber(rawPhone);
    const config = await this.getOrCreateConfig();
    const current = new Set(Array.isArray(config.pausedPhones) ? config.pausedPhones : []);

    if (paused) {
      current.add(phone);
    } else {
      current.delete(phone);
    }

    const updated = Array.from(current);
    await config.update({ pausedPhones: updated });
    return updated;
  }

  async isPhonePaused(rawPhone: string): Promise<boolean> {
    const phone = whatsappService.normalizePhoneNumber(rawPhone);
    const config = await this.getOrCreateConfig();
    const list = Array.isArray(config.pausedPhones) ? config.pausedPhones : [];
    return list.includes(phone);
  }

  private resolveApiKey(provider: WaBotProvider, storedKey?: string | null): string | null {
    if (storedKey && storedKey.trim()) return storedKey.trim();
    if (provider === 'gemini' && env.GEMINI_API_KEY) return env.GEMINI_API_KEY;
    if (provider === 'openai' && env.OPENAI_API_KEY) return env.OPENAI_API_KEY;
    return null;
  }

  private async buildSystemContext(basePrompt: string, includeCourses: boolean): Promise<string> {
    if (!includeCourses) return basePrompt;

    const courses = await Course.findAll({
      where: { isPublished: true },
      order: [['createdAt', 'ASC']],
    });

    if (courses.length === 0) return basePrompt;

    const courseCatalogText = courses
      .map(
        (c) =>
          `- ${c.title} (${c.duration}, Mode: ${c.mode}): ${c.description.slice(0, 220)}`
      )
      .join('\n');

    return `${basePrompt}\n\nLive Published Academy Courses (never quote fees or pricing in chat; invite users to contact +91 73859 33321 or https://2nomadstudio.com/contact):\n${courseCatalogText}`;
  }

  private matchesKeyword(normalizedText: string, keyword: string): boolean {
    const kw = keyword.trim().toLowerCase();
    if (!kw) return false;
    if (/^[a-z0-9\s]+$/i.test(kw) && kw.length <= 6) {
      const escaped = kw.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      return new RegExp(`\\b${escaped}\\b`, 'i').test(normalizedText);
    }
    return normalizedText.includes(kw);
  }

  private matchQuickReply(text: string, rules: WaQuickReplyRule[]): string | null {
    const normalized = text.toLowerCase();
    for (const rule of rules) {
      if (!Array.isArray(rule.keywords)) continue;
      const matched = rule.keywords.some((kw) => this.matchesKeyword(normalized, kw));
      if (matched && rule.reply) {
        return rule.reply;
      }
    }
    return null;
  }

  private async callGemini(
    apiKey: string,
    modelName: string,
    systemInstruction: string,
    history: Array<{ role: 'user' | 'model'; text: string }>,
    userMessage: string
  ): Promise<string> {
    const model = modelName || 'gemini-2.5-flash';
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`;

    const contents = [
      ...history.map((h) => ({ role: h.role, parts: [{ text: h.text }] })),
      { role: 'user', parts: [{ text: userMessage }] },
    ];

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 15000);

    try {
      const response = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: systemInstruction }] },
          contents,
          generationConfig: { temperature: 0.45, maxOutputTokens: 500 },
        }),
        signal: controller.signal,
      });

      const data: any = await response.json();
      if (!response.ok) {
        throw new Error(data?.error?.message || `Gemini HTTP ${response.status}`);
      }

      const text = data?.candidates?.[0]?.content?.parts
        ?.map((p: any) => p?.text || '')
        .join('')
        .trim();

      if (!text) throw new Error('Gemini returned an empty response');
      return text;
    } finally {
      clearTimeout(timeout);
    }
  }

  private async callOpenAI(
    apiKey: string,
    modelName: string,
    systemInstruction: string,
    history: Array<{ role: 'user' | 'assistant'; content: string }>,
    userMessage: string
  ): Promise<string> {
    const model = modelName || 'gpt-4o-mini';
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 15000);

    try {
      const response = await fetch('https://api.openai.com/v1/chat/completions', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${apiKey}`,
        },
        body: JSON.stringify({
          model,
          temperature: 0.45,
          max_tokens: 500,
          messages: [
            { role: 'system', content: systemInstruction },
            ...history,
            { role: 'user', content: userMessage },
          ],
        }),
        signal: controller.signal,
      });

      const data: any = await response.json();
      if (!response.ok) {
        throw new Error(data?.error?.message || `OpenAI HTTP ${response.status}`);
      }

      const text = data?.choices?.[0]?.message?.content?.trim();
      if (!text) throw new Error('OpenAI returned an empty response');
      return text;
    } finally {
      clearTimeout(timeout);
    }
  }

  /**
   * Generate an AI or rule-based response for a user message (used by webhook & simulator).
   */
  async generateReply(
    incomingText: string,
    options: {
      phoneNumber?: string;
      historyOverride?: Array<{ direction: 'inbound' | 'outbound'; body: string }>;
      configOverride?: Partial<{
        provider: WaBotProvider;
        apiKey: string;
        modelName: string;
        systemPrompt: string;
        includeCourseCatalog: boolean;
        fallbackMessage: string;
        maxContextMessages: number;
        handoffKeywords: string[];
        quickReplies: WaQuickReplyRule[];
      }>;
    } = {}
  ): Promise<BotReplyResult> {
    const saved = await this.getOrCreateConfig();
    const provider = options.configOverride?.provider ?? saved.provider;
    const modelName = options.configOverride?.modelName ?? saved.modelName;
    const systemPrompt = options.configOverride?.systemPrompt ?? saved.systemPrompt;
    const includeCourseCatalog =
      options.configOverride?.includeCourseCatalog ?? saved.includeCourseCatalog;
    const fallbackMessage = options.configOverride?.fallbackMessage ?? saved.fallbackMessage;
    const maxContextMessages =
      options.configOverride?.maxContextMessages ?? saved.maxContextMessages;
    const handoffKeywords = options.configOverride?.handoffKeywords ?? saved.handoffKeywords ?? [];
    const quickReplies = options.configOverride?.quickReplies ?? saved.quickReplies ?? [];

    const lowerText = incomingText.toLowerCase();
    const handoffTriggered =
      Array.isArray(handoffKeywords) &&
      handoffKeywords.some((kw) => kw && lowerText.includes(kw.toLowerCase()));

    if (handoffTriggered) {
      return {
        reply:
          'I am connecting you directly with a 2NOMADS Studio mentor now. Someone from our Pune desk (+91 73859 33321) will reply shortly!',
        source: 'handoff',
        handoffTriggered: true,
      };
    }

    const apiKey = this.resolveApiKey(
      provider,
      options.configOverride?.apiKey || saved.apiKey
    );

    if (provider === 'rule_based' || !apiKey) {
      const quickReply = this.matchQuickReply(incomingText, quickReplies);
      if (quickReply) {
        return { reply: quickReply, source: 'rule_based', handoffTriggered: false };
      }
      return { reply: fallbackMessage, source: 'fallback', handoffTriggered: false };
    }

    let rawHistory: Array<{ direction: 'inbound' | 'outbound'; body: string }> =
      options.historyOverride || [];

    if (!options.historyOverride && options.phoneNumber) {
      const normalized = whatsappService.normalizePhoneNumber(options.phoneNumber);
      const recent = await WhatsAppMessage.findAll({
        where: { phoneNumber: normalized },
        order: [['timestamp', 'DESC']],
        limit: Math.max(1, maxContextMessages),
      });
      rawHistory = recent.reverse().map((m) => ({ direction: m.direction, body: m.body }));
    }

    try {
      const fullSystemPrompt = await this.buildSystemContext(systemPrompt, includeCourseCatalog);

      if (provider === 'gemini') {
        const geminiHistory = rawHistory.map((m) => ({
          role: m.direction === 'inbound' ? ('user' as const) : ('model' as const),
          text: m.body,
        }));
        const reply = await this.callGemini(
          apiKey,
          modelName,
          fullSystemPrompt,
          geminiHistory,
          incomingText
        );
        return { reply, source: 'gemini', handoffTriggered: false };
      }

      if (provider === 'openai') {
        const openAiHistory = rawHistory.map((m) => ({
          role: m.direction === 'inbound' ? ('user' as const) : ('assistant' as const),
          content: m.body,
        }));
        const reply = await this.callOpenAI(
          apiKey,
          modelName,
          fullSystemPrompt,
          openAiHistory,
          incomingText
        );
        return { reply, source: 'openai', handoffTriggered: false };
      }
    } catch (error: any) {
      console.error('❌ [WhatsAppBotService] AI generation failed:', error.message);
      const quickReply = this.matchQuickReply(incomingText, quickReplies);
      return {
        reply: quickReply || fallbackMessage,
        source: quickReply ? 'rule_based' : 'fallback',
        handoffTriggered: false,
        error: error.message,
      };
    }

    return { reply: fallbackMessage, source: 'fallback', handoffTriggered: false };
  }

  /**
   * Persist inbound WhatsApp message and automatically reply if the AI bot is active.
   */
  async handleIncomingWebhookMessage(msg: IncomingWebhookMessage): Promise<void> {
    const normalizedPhone = whatsappService.normalizePhoneNumber(msg.phoneNumber);

    if (msg.waMessageId) {
      const existing = await WhatsAppMessage.findOne({ where: { waMessageId: msg.waMessageId } });
      if (existing) return;
    }

    await WhatsAppMessage.create({
      waMessageId: msg.waMessageId || null,
      phoneNumber: normalizedPhone,
      contactName: msg.contactName || null,
      direction: 'inbound',
      messageType: msg.messageType || 'text',
      body: msg.body,
      status: 'received',
      metadata: msg.rawPayload || {},
      timestamp: msg.timestamp || new Date(),
    });

    if (isOptOutMessage(msg.body)) {
      await whatsappContactsService.upsertContact({ phoneNumber: normalizedPhone, optedOut: true });
      return;
    }

    const config = await this.getOrCreateConfig();
    if (!config.isEnabled) return;

    const paused = Array.isArray(config.pausedPhones) && config.pausedPhones.includes(normalizedPhone);
    if (paused) return;

    const generated = await this.generateReply(msg.body, { phoneNumber: normalizedPhone });

    if (generated.handoffTriggered) {
      await this.setPhonePaused(normalizedPhone, true);
    }

    const sendRes = await whatsappService.sendTextMessage(normalizedPhone, generated.reply);

    await WhatsAppMessage.create({
      waMessageId: sendRes.messageId || null,
      phoneNumber: normalizedPhone,
      contactName: msg.contactName || null,
      direction: 'outbound',
      messageType: 'text',
      body: generated.reply,
      isAiGenerated: true,
      status: sendRes.success ? 'sent' : 'failed',
      errorMessage: sendRes.error || null,
      metadata: { aiSource: generated.source, aiError: generated.error },
      timestamp: new Date(),
    });
  }
}

export const whatsappBotService = new WhatsAppBotService();
