import fs from 'fs';
import path from 'path';
import { env } from '../config/env';

const WHATSAPP_ASSETS_DIR = path.resolve(__dirname, '../../assets/whatsapp');
const FRONTEND_WHATSAPP_ASSETS_DIR = path.resolve(
  __dirname,
  '../../../frontend/public/images/whatsapp'
);
const BUNDLED_IMAGE_FILES: Record<string, string> = {
  '2nomad_crismistmas.png': path.join(WHATSAPP_ASSETS_DIR, '2nomad_crismistmas.png'),
  '2nomad_newyear.png': path.join(WHATSAPP_ASSETS_DIR, '2nomad_newyear.png'),
};
const BUNDLED_TEMPLATE_IMAGE_MAP: Record<string, string> = {
  nomads_christmas_greetings: BUNDLED_IMAGE_FILES['2nomad_crismistmas.png'],
  nomads_new_year_greetings: BUNDLED_IMAGE_FILES['2nomad_newyear.png'],
};

const TEMPLATE_CACHE_TTL_MS = 60 * 1000;

export interface SendWhatsAppResult {
  success: boolean;
  messageId?: string;
  error?: string;
}

export interface WhatsAppTemplateComponent {
  type: 'header' | 'body' | 'button';
  sub_type?: 'url' | 'quick_reply';
  index?: string;
  parameters: Array<{
    type: 'text' | 'currency' | 'date_time' | 'image' | 'document';
    parameter_name?: string;
    text?: string;
    [key: string]: any;
  }>;
}

export interface MetaTemplateComponentRecord {
  type: string;
  format?: string;
  text?: string;
  example?: Record<string, any>;
  buttons?: Array<{ type: string; text: string; url?: string; example?: string[] }>;
}

export interface MetaTemplateRecord {
  id: string;
  name: string;
  status: string;
  category: string;
  language: string;
  parameter_format?: 'POSITIONAL' | 'NAMED' | string;
  components?: MetaTemplateComponentRecord[];
  rejected_reason?: string;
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

export interface SendTemplateOptions {
  headerImageUrl?: string;
  headerMediaId?: string;
  headerTextParams?: string[];
  buttonUrlParams?: string[];
}

interface ExtractedBodyPlaceholders {
  format: 'POSITIONAL' | 'NAMED';
  names: string[];
  count: number;
}

/**
 * Sanitize template text parameter values to satisfy Meta Cloud API rules
 * (no newlines, tabs, or 5+ consecutive spaces).
 */
export function sanitizeTemplateParam(value: unknown): string {
  return String(value ?? '')
    .replace(/[\r\n\t]+/g, ' ')
    .replace(/ {5,}/g, '    ')
    .trim();
}

/**
 * Inspect a Meta template's BODY component to determine positional vs named variable expectations.
 */
export function extractBodyPlaceholders(
  template?: Pick<MetaTemplateRecord, 'parameter_format' | 'components'> | null
): ExtractedBodyPlaceholders {
  const bodyComp = template?.components?.find((c) => c.type === 'BODY');
  const bodyText = bodyComp?.text || '';
  const tokens = Array.from(bodyText.matchAll(/\{\{([^{}]+)\}\}/g)).map((m) => m[1].trim());
  const hasNonNumeric = tokens.some((t) => !/^\d+$/.test(t));
  const isNamed = template?.parameter_format === 'NAMED' || hasNonNumeric;

  if (isNamed) {
    const uniqueNames: string[] = [];
    for (const token of tokens) {
      if (token && !uniqueNames.includes(token)) {
        uniqueNames.push(token);
      }
    }
    if (uniqueNames.length === 0 && Array.isArray(bodyComp?.example?.['body_text_named_params'])) {
      for (const entry of bodyComp.example['body_text_named_params']) {
        if (entry?.param_name && !uniqueNames.includes(entry.param_name)) {
          uniqueNames.push(String(entry.param_name));
        }
      }
    }
    return { format: 'NAMED', names: uniqueNames, count: uniqueNames.length };
  }

  const maxIndex = tokens.reduce((max, token) => {
    const num = parseInt(token, 10);
    return Number.isFinite(num) ? Math.max(max, num) : max;
  }, 0);

  return {
    format: 'POSITIONAL',
    names: Array.from({ length: maxIndex }, (_, i) => String(i + 1)),
    count: maxIndex,
  };
}

/**
 * Build validated Meta template components matching the template's exact header, body, and button schema.
 */
export function buildTemplateComponents(
  templateName: string,
  template: MetaTemplateRecord | null,
  parameters: string[] = [],
  headerImage?: { id?: string; link?: string },
  options?: Pick<SendTemplateOptions, 'headerTextParams' | 'buttonUrlParams'>
): { components: WhatsAppTemplateComponent[]; error?: string } {
  const components: WhatsAppTemplateComponent[] = [];
  const headerComp = template?.components?.find((c) => c.type === 'HEADER');

  if (template) {
    const headerFormat = (headerComp?.format || '').toUpperCase();

    if (headerFormat === 'IMAGE') {
      let resolvedImage = headerImage;
      if (!resolvedImage) {
        const exampleHandle = headerComp?.example?.['header_handle']?.[0];
        if (typeof exampleHandle === 'string' && /^https:\/\//i.test(exampleHandle)) {
          resolvedImage = { link: exampleHandle };
        }
      }
      if (!resolvedImage) {
        return {
          components: [],
          error: `Template "${templateName}" has an Image Header and requires a header image URL.`,
        };
      }
      components.push({
        type: 'header',
        parameters: [{ type: 'image', image: resolvedImage }],
      });
    } else if (headerFormat === 'VIDEO' || headerFormat === 'DOCUMENT') {
      return {
        components: [],
        error: `Template "${templateName}" requires a ${headerFormat.toLowerCase()} header, which is not yet supported for sending here.`,
      };
    } else if (headerFormat === 'TEXT' && headerComp?.text) {
      const headerTokens = Array.from(headerComp.text.matchAll(/\{\{([^{}]+)\}\}/g)).map((m) =>
        m[1].trim()
      );
      if (headerTokens.length > 0) {
        const headerIsNamed =
          template.parameter_format === 'NAMED' || headerTokens.some((t) => !/^\d+$/.test(t));
        const uniqueHeaderNames = headerIsNamed
          ? Array.from(new Set(headerTokens))
          : Array.from(
              {
                length: headerTokens.reduce(
                  (max, t) => Math.max(max, parseInt(t, 10) || 0),
                  0
                ),
              },
              (_, i) => String(i + 1)
            );
        const rawHeaderVals =
          options?.headerTextParams && options.headerTextParams.length > 0
            ? options.headerTextParams
            : headerIsNamed && Array.isArray(headerComp.example?.['header_text_named_params'])
              ? uniqueHeaderNames.map(
                  (name) =>
                    headerComp.example?.['header_text_named_params']?.find(
                      (p: any) => p?.param_name === name
                    )?.example || ''
                )
              : Array.isArray(headerComp.example?.['header_text'])
                ? headerComp.example['header_text']
                : [];
        const sanitizedHeader = uniqueHeaderNames.map((_, idx) =>
          sanitizeTemplateParam(rawHeaderVals[idx])
        );
        if (sanitizedHeader.some((v) => !v)) {
          return {
            components: [],
            error: `Template "${templateName}" has dynamic variable(s) in its text header that are missing values.`,
          };
        }
        components.push({
          type: 'header',
          parameters: sanitizedHeader.map((val, idx) =>
            headerIsNamed
              ? { type: 'text', parameter_name: uniqueHeaderNames[idx], text: val }
              : { type: 'text', text: val }
          ),
        });
      }
    }

    const bodySpec = extractBodyPlaceholders(template);
    if (bodySpec.count > 0) {
      const sanitizedParams = parameters.slice(0, bodySpec.count).map(sanitizeTemplateParam);
      if (sanitizedParams.length < bodySpec.count || sanitizedParams.some((v) => !v)) {
        return {
          components: [],
          error: `Template "${templateName}" expects ${bodySpec.count} non-empty body parameter(s) (${bodySpec.names.join(', ')}).`,
        };
      }
      components.push({
        type: 'body',
        parameters: sanitizedParams.map((val, idx) =>
          bodySpec.format === 'NAMED'
            ? { type: 'text', parameter_name: bodySpec.names[idx], text: val }
            : { type: 'text', text: val }
        ),
      });
    }

    const buttonsComp = template.components?.find((c) => c.type === 'BUTTONS');
    if (Array.isArray(buttonsComp?.buttons)) {
      let dynamicBtnIdx = 0;
      for (let i = 0; i < buttonsComp.buttons.length; i += 1) {
        const btn = buttonsComp.buttons[i];
        if (btn.type === 'URL' && btn.url && /\{\{[^}]+\}\}/.test(btn.url)) {
          const val = sanitizeTemplateParam(
            options?.buttonUrlParams?.[dynamicBtnIdx] ?? btn.example?.[0] ?? ''
          );
          if (!val) {
            return {
              components: [],
              error: `Template "${templateName}" has a dynamic URL button parameter that is missing a value.`,
            };
          }
          components.push({
            type: 'button',
            sub_type: 'url',
            index: String(i),
            parameters: [{ type: 'text', text: val }],
          });
          dynamicBtnIdx += 1;
        }
      }
    }

    return { components };
  }

  if (headerImage) {
    components.push({
      type: 'header',
      parameters: [{ type: 'image', image: headerImage }],
    });
  }
  const cleanParams = parameters.map(sanitizeTemplateParam).filter(Boolean);
  if (cleanParams.length > 0) {
    components.push({
      type: 'body',
      parameters: cleanParams.map((text) => ({ type: 'text', text })),
    });
  }
  return { components };
}

export class WhatsAppService {
  private mediaIdCache = new Map<string, { id: string; expiresAt: number }>();
  private templateCache: { templates: MetaTemplateRecord[]; expiresAt: number } | null = null;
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

  private detectImageMimeType(filePath: string): string {
    const ext = path.extname(filePath).toLowerCase();
    const mimeMap: Record<string, string> = {
      '.jpg': 'image/jpeg',
      '.jpeg': 'image/jpeg',
      '.webp': 'image/webp',
      '.png': 'image/png',
      '.pdf': 'application/pdf',
      '.mp4': 'video/mp4',
      '.3gp': 'video/3gpp',
      '.mp3': 'audio/mpeg',
      '.ogg': 'audio/ogg',
      '.aac': 'audio/aac',
      '.m4a': 'audio/mp4',
      '.amr': 'audio/amr',
      '.doc': 'application/msword',
      '.docx': 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      '.xls': 'application/vnd.ms-excel',
      '.xlsx': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      '.ppt': 'application/vnd.ms-powerpoint',
      '.pptx': 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
      '.txt': 'text/plain',
    };
    return mimeMap[ext] || 'application/octet-stream';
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
        const rawCode = data?.error?.code ? String(data.error.code).trim() : '';
        const rawMsg = String(
          data?.error?.error_user_msg ||
            data?.error?.message ||
            `HTTP ${response.status} from Meta WhatsApp API`
        ).trim();
        const errorMsg =
          rawCode && !rawMsg.includes(`#${rawCode}`) ? `(#${rawCode}) ${rawMsg}` : rawMsg;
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
   * Shared helper to dispatch a WhatsApp Cloud API message payload (with mock mode support).
   */
  private async dispatchMetaMessage(
    to: string,
    payload: Record<string, any>,
    mockSummary: string
  ): Promise<SendWhatsAppResult> {
    const formattedPhone = this.formatPhoneNumber(to);

    if (this.isMockMode()) {
      const mockId = `mock_wamid_${Date.now()}_${Math.random().toString(36).substring(7)}`;
      console.log('\n-----------------------------------------------------------');
      console.log(`💬 [WhatsAppService:MOCK] ${mockSummary}`);
      console.log(`   To:       +${formattedPhone}`);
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
        ...payload,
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
   * Send an image, video, audio, or document message (valid within 24h customer care window).
   */
  async sendMediaMessage(
    to: string,
    opts: {
      mediaType: 'image' | 'video' | 'audio' | 'document';
      mediaId?: string;
      link?: string;
      caption?: string;
      filename?: string;
    }
  ): Promise<SendWhatsAppResult> {
    const mediaPayload: Record<string, any> = opts.mediaId
      ? { id: opts.mediaId }
      : { link: opts.link };

    if (opts.caption && (opts.mediaType === 'image' || opts.mediaType === 'video' || opts.mediaType === 'document')) {
      mediaPayload.caption = opts.caption;
    }
    if (opts.filename && opts.mediaType === 'document') {
      mediaPayload.filename = opts.filename;
    }

    return this.dispatchMetaMessage(
      to,
      { type: opts.mediaType, [opts.mediaType]: mediaPayload },
      `Media (${opts.mediaType}) ${opts.filename || opts.link || opts.mediaId || ''}`
    );
  }

  /**
   * Send an interactive quick-reply buttons message (1 to 3 buttons, max 20 chars per title).
   */
  async sendInteractiveButtonsMessage(
    to: string,
    opts: {
      body: string;
      buttons: Array<{ id: string; title: string }>;
      headerText?: string;
      footerText?: string;
    }
  ): Promise<SendWhatsAppResult> {
    const interactive: Record<string, any> = {
      type: 'button',
      body: { text: opts.body },
      action: {
        buttons: opts.buttons.slice(0, 3).map((b, idx) => ({
          type: 'reply',
          reply: {
            id: (b.id || `btn_${idx + 1}`).slice(0, 256),
            title: b.title.slice(0, 20),
          },
        })),
      },
    };
    if (opts.headerText) interactive.header = { type: 'text', text: opts.headerText.slice(0, 60) };
    if (opts.footerText) interactive.footer = { text: opts.footerText.slice(0, 60) };

    return this.dispatchMetaMessage(
      to,
      { type: 'interactive', interactive },
      `Interactive Buttons (${opts.buttons.length}): ${opts.body.slice(0, 60)}`
    );
  }

  /**
   * Send an interactive list menu message (up to 10 rows).
   */
  async sendInteractiveListMessage(
    to: string,
    opts: {
      body: string;
      buttonText: string;
      sections: Array<{
        title?: string;
        rows: Array<{ id: string; title: string; description?: string }>;
      }>;
      headerText?: string;
      footerText?: string;
    }
  ): Promise<SendWhatsAppResult> {
    const interactive: Record<string, any> = {
      type: 'list',
      body: { text: opts.body },
      action: {
        button: (opts.buttonText || 'View Options').slice(0, 20),
        sections: opts.sections.map((s) => ({
          ...(s.title ? { title: s.title.slice(0, 24) } : {}),
          rows: s.rows.slice(0, 10).map((r, idx) => ({
            id: (r.id || `row_${idx + 1}`).slice(0, 200),
            title: r.title.slice(0, 24),
            ...(r.description ? { description: r.description.slice(0, 72) } : {}),
          })),
        })),
      },
    };
    if (opts.headerText) interactive.header = { type: 'text', text: opts.headerText.slice(0, 60) };
    if (opts.footerText) interactive.footer = { text: opts.footerText.slice(0, 60) };

    return this.dispatchMetaMessage(
      to,
      { type: 'interactive', interactive },
      `Interactive List: ${opts.body.slice(0, 60)}`
    );
  }

  /**
   * Send an interactive CTA URL button message.
   */
  async sendInteractiveCtaUrlMessage(
    to: string,
    opts: {
      body: string;
      displayText: string;
      url: string;
      headerText?: string;
      footerText?: string;
    }
  ): Promise<SendWhatsAppResult> {
    const interactive: Record<string, any> = {
      type: 'cta_url',
      body: { text: opts.body },
      action: {
        name: 'cta_url',
        parameters: {
          display_text: opts.displayText.slice(0, 20),
          url: opts.url,
        },
      },
    };
    if (opts.headerText) interactive.header = { type: 'text', text: opts.headerText.slice(0, 60) };
    if (opts.footerText) interactive.footer = { text: opts.footerText.slice(0, 60) };

    return this.dispatchMetaMessage(
      to,
      { type: 'interactive', interactive },
      `Interactive CTA URL (${opts.displayText} -> ${opts.url})`
    );
  }

  /**
   * Send a location pin message.
   */
  async sendLocationMessage(
    to: string,
    opts: { latitude: number; longitude: number; name?: string; address?: string }
  ): Promise<SendWhatsAppResult> {
    return this.dispatchMetaMessage(
      to,
      {
        type: 'location',
        location: {
          latitude: opts.latitude,
          longitude: opts.longitude,
          ...(opts.name ? { name: opts.name } : {}),
          ...(opts.address ? { address: opts.address } : {}),
        },
      },
      `Location: ${opts.name || `${opts.latitude},${opts.longitude}`}`
    );
  }

  /**
   * Send a contact card (vCard) message.
   */
  async sendContactsMessage(
    to: string,
    opts: {
      contacts: Array<{
        name: { formatted_name: string; first_name?: string; last_name?: string };
        phones?: Array<{ phone: string; type?: string }>;
        emails?: Array<{ email: string; type?: string }>;
        org?: { company?: string; title?: string };
      }>;
    }
  ): Promise<SendWhatsAppResult> {
    return this.dispatchMetaMessage(
      to,
      { type: 'contacts', contacts: opts.contacts },
      `Contact Card: ${opts.contacts[0]?.name?.formatted_name || 'Contact'}`
    );
  }

  /**
   * Send a Meta WhatsApp Flow (in-chat form) message.
   */
  async sendInteractiveFlowMessage(
    to: string,
    opts: {
      flowId: string;
      flowCta: string;
      body: string;
      flowToken?: string;
      headerText?: string;
      footerText?: string;
    }
  ): Promise<SendWhatsAppResult> {
    const interactive: Record<string, any> = {
      type: 'flow',
      body: { text: opts.body },
      action: {
        name: 'flow',
        parameters: {
          flow_message_version: '3',
          flow_token: opts.flowToken || `flow_${Date.now()}`,
          flow_id: opts.flowId,
          flow_cta: (opts.flowCta || 'Open Form').slice(0, 20),
          flow_action: 'navigate',
        },
      },
    };
    if (opts.headerText) interactive.header = { type: 'text', text: opts.headerText.slice(0, 60) };
    if (opts.footerText) interactive.footer = { text: opts.footerText.slice(0, 60) };

    return this.dispatchMetaMessage(
      to,
      { type: 'interactive', interactive },
      `WhatsApp Flow (${opts.flowId}): ${opts.body.slice(0, 50)}`
    );
  }

  /**
   * Upload a local image asset to Meta WhatsApp Cloud Media API and cache the returned media ID.
   */
  async uploadMediaFile(filePath: string, mimeType?: string): Promise<MetaGraphResult<{ id: string }>> {
    if (!fs.existsSync(filePath)) {
      return { ok: false, status: 404, error: `Media asset not found: ${path.basename(filePath)}` };
    }

    const resolvedMimeType = mimeType || this.detectImageMimeType(filePath);

    if (this.isMockMode()) {
      return { ok: true, status: 200, data: { id: `mock_media_${path.basename(filePath)}` } };
    }

    const cached = this.mediaIdCache.get(filePath);
    if (cached && cached.expiresAt > Date.now()) {
      return { ok: true, status: 200, data: { id: cached.id } };
    }

    if (!env.WHATSAPP_ACCESS_TOKEN || !env.WHATSAPP_PHONE_NUMBER_ID) {
      return { ok: false, status: 400, error: 'WhatsApp API credentials are not configured' };
    }

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 25000);

    try {
      const buffer = await fs.promises.readFile(filePath);
      const form = new FormData();
      form.append('messaging_product', 'whatsapp');
      form.append('type', resolvedMimeType);
      form.append('file', new Blob([buffer], { type: resolvedMimeType }), path.basename(filePath));

      const url = `https://graph.facebook.com/${env.WHATSAPP_API_VERSION}/${env.WHATSAPP_PHONE_NUMBER_ID}/media`;
      const response = await fetch(url, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${env.WHATSAPP_ACCESS_TOKEN}`,
        },
        body: form,
        signal: controller.signal,
      });

      const data: any = await response.json().catch(() => ({}));
      if (!response.ok || !data?.id) {
        const errorMsg =
          data?.error?.error_user_msg ||
          data?.error?.message ||
          `HTTP ${response.status} uploading media to Meta`;
        return { ok: false, status: response.status, data, error: errorMsg };
      }

      // Cache for 12 hours (Meta media IDs remain valid up to 30 days)
      this.mediaIdCache.set(filePath, {
        id: String(data.id),
        expiresAt: Date.now() + 12 * 60 * 60 * 1000,
      });

      return { ok: true, status: response.status, data: { id: String(data.id) } };
    } catch (error: any) {
      return {
        ok: false,
        status: 500,
        error: error?.name === 'AbortError' ? 'Meta media upload timed out' : error.message,
      };
    } finally {
      clearTimeout(timeout);
    }
  }

  private findExistingAssetPath(filename: string): string | null {
    if (!filename || !/^[a-zA-Z0-9._-]+\.(png|jpe?g|webp)$/i.test(filename)) {
      return null;
    }
    const candidates = [
      BUNDLED_IMAGE_FILES[filename],
      path.join(WHATSAPP_ASSETS_DIR, filename),
      path.join(FRONTEND_WHATSAPP_ASSETS_DIR, filename),
    ].filter(Boolean);

    for (const candidate of candidates) {
      if (fs.existsSync(candidate)) {
        return candidate;
      }
    }
    return null;
  }

  private resolveBundledFileFromUrl(rawUrl: string): string | null {
    const clean = rawUrl.split('?')[0].split('#')[0].trim();
    const base = path.basename(clean);
    if (base && BUNDLED_IMAGE_FILES[base]) {
      return this.findExistingAssetPath(base) || BUNDLED_IMAGE_FILES[base];
    }
    if (
      clean.startsWith('/images/whatsapp/') ||
      /^https:\/\/(?:www\.)?2nomadstudio\.com\/images\/whatsapp\//i.test(clean)
    ) {
      return this.findExistingAssetPath(base);
    }
    return null;
  }

  private async resolveTemplateHeaderImage(
    templateName: string,
    options?: SendTemplateOptions
  ): Promise<{ image?: { id?: string; link?: string }; error?: string }> {
    if (options?.headerMediaId) {
      return { image: { id: options.headerMediaId } };
    }

    const rawUrl = options?.headerImageUrl?.trim();
    if (rawUrl) {
      const bundledFile = this.resolveBundledFileFromUrl(rawUrl);
      if (bundledFile) {
        const uploaded = await this.uploadMediaFile(bundledFile);
        if (!uploaded.ok || !uploaded.data?.id) {
          return { error: uploaded.error || 'Failed to upload bundled header image to Meta' };
        }
        return { image: { id: uploaded.data.id } };
      }

      if (/^https:\/\//i.test(rawUrl)) {
        return { image: { link: rawUrl } };
      }

      return {
        error: 'Header image URL must be a valid HTTPS link or one of the bundled studio assets.',
      };
    }

    const defaultBundled = BUNDLED_TEMPLATE_IMAGE_MAP[templateName];
    if (defaultBundled) {
      const existing =
        this.findExistingAssetPath(path.basename(defaultBundled)) || defaultBundled;
      const uploaded = await this.uploadMediaFile(existing);
      if (!uploaded.ok || !uploaded.data?.id) {
        return { error: uploaded.error || 'Failed to upload default header image to Meta' };
      }
      return { image: { id: uploaded.data.id } };
    }

    return {};
  }

  private async resolveTemplateMetadata(
    templateName: string,
    languageCode: string
  ): Promise<{
    template: MetaTemplateRecord | null;
    resolvedLanguage: string;
    error?: string;
  }> {
    if (this.isMockMode() || !env.WHATSAPP_WABA_ID) {
      return { template: null, resolvedLanguage: languageCode };
    }

    const getTemplates = async (forceRefresh = false) => {
      if (!forceRefresh && this.templateCache && this.templateCache.expiresAt > Date.now()) {
        return { templates: this.templateCache.templates, error: undefined };
      }
      return this.listTemplates();
    };

    let listed = await getTemplates(false);
    if (listed.error) {
      return { template: null, resolvedLanguage: languageCode };
    }

    const matchTemplates = (list: MetaTemplateRecord[]) => list.filter((t) => t.name === templateName);
    let matches = matchTemplates(listed.templates);

    if (matches.length === 0) {
      listed = await getTemplates(true);
      if (listed.error) {
        return { template: null, resolvedLanguage: languageCode };
      }
      matches = matchTemplates(listed.templates);
    }

    if (matches.length === 0) {
      return {
        template: null,
        resolvedLanguage: languageCode,
        error: `Template "${templateName}" does not exist in Meta WhatsApp Manager yet.`,
      };
    }

    const exact = matches.find((t) => t.language === languageCode);
    const approvedMatches = matches.filter((t) => t.status === 'APPROVED');
    const langBase = languageCode.split('_')[0].toLowerCase();
    const sameLocaleApproved = approvedMatches.find(
      (t) => t.language.split('_')[0].toLowerCase() === langBase
    );

    if (exact && exact.status === 'APPROVED') {
      return { template: exact, resolvedLanguage: exact.language };
    }
    if (sameLocaleApproved) {
      return { template: sameLocaleApproved, resolvedLanguage: sameLocaleApproved.language };
    }
    if (approvedMatches.length === 1) {
      return { template: approvedMatches[0], resolvedLanguage: approvedMatches[0].language };
    }
    if (approvedMatches.length > 1) {
      const available = approvedMatches.map((t) => t.language).join(', ');
      return {
        template: approvedMatches[0],
        resolvedLanguage: languageCode,
        error: `Template "${templateName}" does not exist in "${languageCode}". Available approved languages: ${available}.`,
      };
    }

    const pendingOrRejected = exact || matches[0];
    return {
      template: pendingOrRejected,
      resolvedLanguage: pendingOrRejected.language || languageCode,
      error: `Template "${templateName}" is currently ${pendingOrRejected.status} on Meta and cannot be sent until approved.`,
    };
  }

  /**
   * Send a pre-approved Meta WhatsApp template message.
   */
  async sendTemplateMessage(
    to: string,
    templateName: string,
    parameters: string[] = [],
    languageCode = 'en',
    options?: SendTemplateOptions
  ): Promise<SendWhatsAppResult> {
    const formattedPhone = this.formatPhoneNumber(to);
    const metaLookup = await this.resolveTemplateMetadata(templateName, languageCode);
    if (metaLookup.error) {
      return { success: false, error: metaLookup.error };
    }

    const resolvedLanguage = metaLookup.resolvedLanguage || languageCode;
    const headerComp = metaLookup.template?.components?.find((c) => c.type === 'HEADER');
    const needsImageHeader = metaLookup.template
      ? (headerComp?.format || '').toUpperCase() === 'IMAGE'
      : Boolean(
          options?.headerMediaId ||
            options?.headerImageUrl?.trim() ||
            BUNDLED_TEMPLATE_IMAGE_MAP[templateName]
        );

    const headerResolution = needsImageHeader
      ? await this.resolveTemplateHeaderImage(templateName, options)
      : {};
    if (headerResolution.error) {
      return { success: false, error: headerResolution.error };
    }

    const built = buildTemplateComponents(
      templateName,
      metaLookup.template,
      parameters,
      headerResolution.image,
      options
    );
    if (built.error) {
      return { success: false, error: built.error };
    }
    const components = built.components;

    if (this.isMockMode()) {
      const mockId = `mock_wamid_template_${Date.now()}_${Math.random().toString(36).substring(7)}`;
      console.log('\n-----------------------------------------------------------');
      console.log('💬 [WhatsAppService:MOCK] Simulated WhatsApp Template Dispatch');
      console.log(`   To:         +${formattedPhone} (original: ${to})`);
      console.log(`   Template:   ${templateName} (${resolvedLanguage})`);
      if (headerResolution.image) {
        console.log(`   Header Img: ${JSON.stringify(headerResolution.image)}`);
      }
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
            code: resolvedLanguage,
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
  async listTemplates(): Promise<{ templates: MetaTemplateRecord[]; error?: string }> {
    if (this.isMockMode() || !env.WHATSAPP_WABA_ID) {
      return {
        templates: [],
        error: env.WHATSAPP_WABA_ID
          ? undefined
          : 'WHATSAPP_WABA_ID is not configured in backend/.env',
      };
    }

    const result = await this.callMetaGraphApi(
      `${env.WHATSAPP_WABA_ID}/message_templates?fields=id,name,status,category,language,parameter_format,components,rejected_reason&limit=100`
    );

    if (!result.ok) {
      return { templates: [], error: result.error };
    }

    const templates: MetaTemplateRecord[] = Array.isArray(result.data?.data) ? result.data.data : [];
    this.templateCache = { templates, expiresAt: Date.now() + TEMPLATE_CACHE_TTL_MS };
    return { templates };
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

    this.templateCache = null;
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

    this.templateCache = null;
    const encodedName = encodeURIComponent(templateName);
    return this.callMetaGraphApi(`${env.WHATSAPP_WABA_ID}/message_templates?name=${encodedName}`, {
      method: 'DELETE',
    });
  }
}

export const whatsappService = new WhatsAppService();
