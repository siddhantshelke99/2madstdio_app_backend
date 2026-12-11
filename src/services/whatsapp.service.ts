import { env } from '../config/env';

export interface SendWhatsAppResult {
  success: boolean;
  messageId?: string;
  error?: string;
}

export interface WhatsAppTemplateComponent {
  type: 'header' | 'body' | 'button';
  parameters: Array<{
    type: 'text' | 'currency' | 'date_time' | 'image' | 'document';
    text?: string;
    [key: string]: any;
  }>;
}

export interface MetaTemplateComponentInput {
  type: 'HEADER' | 'BODY' | 'FOOTER' | 'BUTTONS';
  format?: 'TEXT';
  text?: string;
  example?: Record<string, any>;
  buttons?: Array<{
    type: 'QUICK_REPLY' | 'URL' | 'PHONE_NUMBER';
    text: string;
    url?: string;
    phone_number?: string;
  }>;
}

export interface CreateMetaTemplateInput {
  name: string;
  category: 'UTILITY' | 'MARKETING' | 'AUTHENTICATION';
  language: string;
  components: MetaTemplateComponentInput[];
}

export interface MetaGraphResult<T = any> {
  ok: boolean;
  status: number;
  data?: T;
  error?: string;
}

export class WhatsAppService {
  /**
   * Normalize phone numbers to E.164 digits (defaults 10-digit Indian numbers to +91).
   */
  normalizePhoneNumber(phone: string): string {
    let cleaned = phone.replace(/\D/g, '');

    if (cleaned.length === 11 && cleaned.startsWith('0')) {
      cleaned = `91${cleaned.slice(1)}`;
    } else if (cleaned.length === 10) {
      cleaned = `91${cleaned}`;
    }

    return cleaned;
  }

  private formatPhoneNumber(phone: string): string {
    return this.normalizePhoneNumber(phone);
  }

  private isMockMode(): boolean {
    return (
      env.WHATSAPP_MOCK_MODE ||
      !env.WHATSAPP_PHONE_NUMBER_ID ||
      !env.WHATSAPP_ACCESS_TOKEN
    );
  }

  /**
   * Shared helper for authenticated Meta Graph API requests.
   */
  async callMetaGraphApi<T = any>(
    path: string,
    options: { method?: 'GET' | 'POST' | 'DELETE'; body?: Record<string, any> } = {}
  ): Promise<MetaGraphResult<T>> {
    if (!env.WHATSAPP_ACCESS_TOKEN) {
      return { ok: false, status: 400, error: 'WHATSAPP_ACCESS_TOKEN is not configured' };
    }

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 15000);

    try {
      const url = `https://graph.facebook.com/${env.WHATSAPP_API_VERSION}/${path.replace(/^\//, '')}`;
      const response = await fetch(url, {
        method: options.method || 'GET',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${env.WHATSAPP_ACCESS_TOKEN}`,
        },
        body: options.body ? JSON.stringify(options.body) : undefined,
        signal: controller.signal,
      });

      const data: any = await response.json().catch(() => ({}));

      if (!response.ok) {
        const errorMsg =
          data?.error?.error_user_msg ||
          data?.error?.message ||
          `HTTP ${response.status} from Meta WhatsApp API`;
        return { ok: false, status: response.status, data, error: errorMsg };
      }

      return { ok: true, status: response.status, data };
    } catch (error: any) {
      return {
        ok: false,
        status: 500,
        error: error?.name === 'AbortError' ? 'Meta API request timed out' : error.message,
      };
    } finally {
      clearTimeout(timeout);
    }
  }

  /**
   * Send a freeform direct text WhatsApp message (valid within 24h customer care window).
   */
  async sendTextMessage(to: string, text: string): Promise<SendWhatsAppResult> {
    const formattedPhone = this.formatPhoneNumber(to);

    if (this.isMockMode()) {
      const mockId = `mock_wamid_${Date.now()}_${Math.random().toString(36).substring(7)}`;
      console.log('\n-----------------------------------------------------------');
      console.log('💬 [WhatsAppService:MOCK] Simulated WhatsApp Text Dispatch');
      console.log(`   To:       +${formattedPhone} (original: ${to})`);
      console.log(`   Message:  ${text}`);
      console.log(`   WAMID:    ${mockId}`);
      console.log('-----------------------------------------------------------');
      return { success: true, messageId: mockId };
    }

    const result = await this.callMetaGraphApi(`${env.WHATSAPP_PHONE_NUMBER_ID}/messages`, {
      method: 'POST',
      body: {
        messaging_product: 'whatsapp',
        recipient_type: 'individual',
        to: formattedPhone,
        type: 'text',
        text: {
          preview_url: false,
          body: text,
        },
      },
    });

    if (!result.ok) {
      console.error('❌ [WhatsAppService] Error response from Meta Cloud API:', result.data || result.error);
      return { success: false, error: result.error };
    }

    return {
      success: true,
      messageId: result.data?.messages?.[0]?.id,
    };
  }

  /**
   * Send a pre-approved Meta WhatsApp template message.
   */
  async sendTemplateMessage(
    to: string,
    templateName: string,
    parameters: string[] = [],
    languageCode = 'en'
  ): Promise<SendWhatsAppResult> {
    const formattedPhone = this.formatPhoneNumber(to);

    const components: WhatsAppTemplateComponent[] = [];
    if (parameters.length > 0) {
      components.push({
        type: 'body',
        parameters: parameters.map((param) => ({
          type: 'text',
          text: param,
        })),
      });
    }

    if (this.isMockMode()) {
      const mockId = `mock_wamid_template_${Date.now()}_${Math.random().toString(36).substring(7)}`;
      console.log('\n-----------------------------------------------------------');
      console.log('💬 [WhatsAppService:MOCK] Simulated WhatsApp Template Dispatch');
      console.log(`   To:         +${formattedPhone} (original: ${to})`);
      console.log(`   Template:   ${templateName} (${languageCode})`);
      console.log(`   Parameters: ${JSON.stringify(parameters)}`);
      console.log(`   WAMID:      ${mockId}`);
      console.log('-----------------------------------------------------------');
      return { success: true, messageId: mockId };
    }

    const result = await this.callMetaGraphApi(`${env.WHATSAPP_PHONE_NUMBER_ID}/messages`, {
      method: 'POST',
      body: {
        messaging_product: 'whatsapp',
        recipient_type: 'individual',
        to: formattedPhone,
        type: 'template',
        template: {
          name: templateName,
          language: {
            code: languageCode,
          },
          ...(components.length > 0 ? { components } : {}),
        },
      },
    });

    if (!result.ok) {
      console.error('❌ [WhatsAppService] Error response from Meta Cloud API:', result.data || result.error);
      return { success: false, error: result.error };
    }

    return {
      success: true,
      messageId: result.data?.messages?.[0]?.id,
    };
  }

  /**
   * Helper: Send Registration Confirmation WhatsApp Alert.
   * Uses the approved Meta template when live and approved so new students receive alerts outside a 24h window.
   */
  async sendRegistrationConfirmation(
    to: string,
    studentName: string,
    courseTitle: string,
    duration: string
  ): Promise<SendWhatsAppResult> {
    if (!this.isMockMode() && env.WHATSAPP_WABA_ID) {
      const { templates } = await this.listTemplates();
      const approved = templates.find(
        (t) => t.name === 'nomads_admission_confirmed' && t.status === 'APPROVED'
      );
      if (approved) {
        return this.sendTemplateMessage(
          to,
          'nomads_admission_confirmed',
          [studentName, courseTitle, duration],
          approved.language || 'en'
        );
      }
    }

    const formattedText = `🏎️ *2NOMADS Transportation Design Studio & Academy*

Hello *${studentName}*,

Thank you for applying to the *${courseTitle}* (${duration}) at 2NOMADS Academy in Pune!

Our senior design mentors will contact you shortly to review your portfolio and schedule your studio orientation.

📍 Studio: MSEI, Plot No. T-153/1 Bhosari, Pune
📞 Direct Studio Desk: +91 73859 33321 | Landline: 020-2712 8267
🌐 Website: 2nomads.design`;

    return this.sendTextMessage(to, formattedText);
  }

  /**
   * Fetch live Meta Cloud API phone number and WABA status for the Admin Hub.
   */
  async getMetaAccountOverview(): Promise<Record<string, any>> {
    if (this.isMockMode()) {
      return {
        mockMode: true,
        connected: false,
        phoneNumberId: env.WHATSAPP_PHONE_NUMBER_ID || null,
        wabaId: env.WHATSAPP_WABA_ID || null,
        apiVersion: env.WHATSAPP_API_VERSION,
        phone: null,
        waba: null,
      };
    }

    const phoneRes = await this.callMetaGraphApi(
      `${env.WHATSAPP_PHONE_NUMBER_ID}?fields=id,display_phone_number,verified_name,status,code_verification_status,quality_rating,messaging_limit_tier,platform_type,webhook_configuration,health_status`
    );

    const wabaId = env.WHATSAPP_WABA_ID;
    const wabaRes = wabaId
      ? await this.callMetaGraphApi(
          `${wabaId}?fields=id,name,currency,account_review_status,business_verification_status,health_status`
        )
      : null;

    return {
      mockMode: false,
      connected: phoneRes.ok && phoneRes.data?.status === 'CONNECTED',
      phoneNumberId: env.WHATSAPP_PHONE_NUMBER_ID,
      wabaId: wabaId || null,
      apiVersion: env.WHATSAPP_API_VERSION,
      phone: phoneRes.ok ? phoneRes.data : { error: phoneRes.error },
      waba: wabaRes ? (wabaRes.ok ? wabaRes.data : { error: wabaRes.error }) : null,
    };
  }

  /**
   * Sync WhatsApp message templates from Meta Business Account (WABA).
   */
  async listTemplates(): Promise<{ templates: any[]; error?: string }> {
    if (this.isMockMode() || !env.WHATSAPP_WABA_ID) {
      return {
        templates: [],
        error: env.WHATSAPP_WABA_ID
          ? undefined
          : 'WHATSAPP_WABA_ID is not configured in backend/.env',
      };
    }

    const result = await this.callMetaGraphApi(
      `${env.WHATSAPP_WABA_ID}/message_templates?fields=id,name,status,category,language,components,rejected_reason&limit=100`
    );

    if (!result.ok) {
      return { templates: [], error: result.error };
    }

    return { templates: Array.isArray(result.data?.data) ? result.data.data : [] };
  }

  /**
   * Submit a new message template to Meta for review and approval.
   */
  async createTemplate(input: CreateMetaTemplateInput): Promise<MetaGraphResult> {
    if (!env.WHATSAPP_WABA_ID) {
      return { ok: false, status: 400, error: 'WHATSAPP_WABA_ID is not configured' };
    }
    if (this.isMockMode()) {
      return {
        ok: true,
        status: 200,
        data: { id: `mock_tpl_${Date.now()}`, status: 'PENDING', category: input.category },
      };
    }

    return this.callMetaGraphApi(`${env.WHATSAPP_WABA_ID}/message_templates`, {
      method: 'POST',
      body: {
        name: input.name,
        category: input.category,
        language: input.language,
        components: input.components,
      },
    });
  }

  /**
   * Delete a message template from Meta Business Account by name.
   */
  async deleteTemplate(templateName: string): Promise<MetaGraphResult> {
    if (!env.WHATSAPP_WABA_ID) {
      return { ok: false, status: 400, error: 'WHATSAPP_WABA_ID is not configured' };
    }
    if (this.isMockMode()) {
      return { ok: true, status: 200, data: { success: true } };
    }

    const encodedName = encodeURIComponent(templateName);
    return this.callMetaGraphApi(`${env.WHATSAPP_WABA_ID}/message_templates?name=${encodedName}`, {
      method: 'DELETE',
    });
  }
}

export const whatsappService = new WhatsAppService();
