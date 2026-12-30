import crypto from 'crypto';
import { Request, Response } from 'express';
import { env } from '../config/env';
import { whatsappBotService } from '../services/whatsapp-bot.service';
import { whatsappFormsService } from '../services/whatsapp-forms.service';
import { whatsappCampaignService } from '../services/whatsapp-campaign.service';
import { WaMessageType } from '../models/WhatsAppMessage';

export function formatWebhookStatusError(firstErr: any): string | null {
  if (!firstErr) return null;
  const rawCode = firstErr?.code ? String(firstErr.code).trim() : '';
  const codePrefix = rawCode ? `(#${rawCode}) ` : '';
  const base = String(firstErr?.message || firstErr?.title || '').trim();
  const detail = String(firstErr?.error_data?.details || '').trim();

  if (!base) {
    return rawCode ? `(#${rawCode}) Delivery failed` : null;
  }

  const combined =
    detail && !base.toLowerCase().includes(detail.toLowerCase())
      ? `${base} — ${detail}`
      : base;

  return rawCode && !combined.includes(`#${rawCode}`)
    ? `${codePrefix}${combined}`
    : combined;
}

export class WebhookController {
  private safeCompare(a: string, b: string): boolean {
    const bufA = Buffer.from(a);
    const bufB = Buffer.from(b);
    if (bufA.length !== bufB.length) return false;
    return crypto.timingSafeEqual(bufA, bufB);
  }

  private verifySignature(
    rawBody: Buffer | undefined,
    signatureHeader: string | undefined,
    appSecret: string
  ): boolean {
    if (!rawBody || !signatureHeader || !signatureHeader.startsWith('sha256=')) {
      return false;
    }
    const expected = `sha256=${crypto.createHmac('sha256', appSecret).update(rawBody).digest('hex')}`;
    return this.safeCompare(signatureHeader, expected);
  }

  private extractIncomingText(message: any): { type: WaMessageType; body: string } {
    const rawType = String(message?.type || 'text');
    if (rawType === 'text') {
      return { type: 'text', body: message?.text?.body || '' };
    }
    if (rawType === 'button') {
      return { type: 'interactive', body: message?.button?.text || '[Quick Reply]' };
    }
    if (rawType === 'interactive') {
      if (message?.interactive?.type === 'nfm_reply') {
        const rawJson = message?.interactive?.nfm_reply?.response_json || '{}';
        return {
          type: 'interactive',
          body: `[Form Submission] ${rawJson}`,
        };
      }
      const interactiveBody =
        message?.interactive?.button_reply?.title ||
        message?.interactive?.list_reply?.title ||
        '[Interactive Reply]';
      return { type: 'interactive', body: interactiveBody };
    }
    if (rawType === 'image' || rawType === 'document') {
      const caption = message?.[rawType]?.caption;
      return {
        type: rawType as WaMessageType,
        body: caption ? `[${rawType.toUpperCase()}] ${caption}` : `[${rawType.toUpperCase()} attachment]`,
      };
    }
    return { type: 'system', body: `[${rawType} message]` };
  }

  /**
   * Meta WhatsApp Webhook verification challenge (GET /api/v1/webhooks/whatsapp)
   */
  verifyWhatsApp(req: Request, res: Response): void {
    const mode = req.query['hub.mode'];
    const token = req.query['hub.verify_token'];
    const challenge = req.query['hub.challenge'];

    if (!env.WHATSAPP_WEBHOOK_VERIFY_TOKEN) {
      console.error('❌ [WhatsAppWebhook] WHATSAPP_WEBHOOK_VERIFY_TOKEN is not configured');
      res.status(500).send('Webhook verify token not configured');
      return;
    }

    if (
      mode === 'subscribe' &&
      typeof token === 'string' &&
      this.safeCompare(token, env.WHATSAPP_WEBHOOK_VERIFY_TOKEN)
    ) {
      console.log('✅ [WhatsAppWebhook] Webhook verified successfully');
      res.status(200).type('text/plain').send(typeof challenge === 'string' ? challenge : '');
      return;
    }

    console.warn('⚠️ [WhatsAppWebhook] Verification failed: invalid mode or verify token');
    res.status(403).send('Forbidden');
  }

  /**
   * Meta WhatsApp Webhook event receiver (POST /api/v1/webhooks/whatsapp)
   */
  handleWhatsAppEvent(req: Request, res: Response): void {
    if (env.WHATSAPP_APP_SECRET) {
      const signature = req.get('x-hub-signature-256');
      if (!this.verifySignature(req.rawBody, signature, env.WHATSAPP_APP_SECRET)) {
        console.warn('⚠️ [WhatsAppWebhook] Invalid X-Hub-Signature-256 header');
        res.status(401).send('Invalid signature');
        return;
      }
    }

    const payload = req.body;
    // Acknowledge immediately so Meta webhook delivery does not time out during AI calls.
    res.status(200).send('EVENT_RECEIVED');

    if (payload?.object === 'whatsapp_business_account' && Array.isArray(payload.entry)) {
      setImmediate(() => {
        this.processWebhookEntries(payload.entry).catch((err) => {
          console.error('❌ [WhatsAppWebhook] Async processing error:', err);
        });
      });
    }
  }

  private async processWebhookEntries(entries: any[]): Promise<void> {
    for (const entry of entries) {
      const changes = Array.isArray(entry?.changes) ? entry.changes : [];
      for (const change of changes) {
        const value = change?.value;
        if (!value) continue;

        const contacts = Array.isArray(value.contacts) ? value.contacts : [];
        const contactNameMap = new Map<string, string>();
        for (const c of contacts) {
          if (c?.wa_id && c?.profile?.name) {
            contactNameMap.set(String(c.wa_id), String(c.profile.name));
          }
        }

        if (Array.isArray(value.messages)) {
          for (const message of value.messages) {
            const from = String(message?.from || '');
            if (!from) continue;

            const extracted = this.extractIncomingText(message);
            if (!extracted.body) continue;

            if (message?.type === 'interactive' && message?.interactive?.type === 'nfm_reply') {
              try {
                const parsedPayload = JSON.parse(message?.interactive?.nfm_reply?.response_json || '{}');
                await whatsappFormsService.recordWebhookSubmission({
                  phoneNumber: from,
                  contactName: contactNameMap.get(from) || null,
                  flowToken: parsedPayload?.flow_token || null,
                  payload: parsedPayload,
                });
              } catch (err) {
                console.error('⚠️ [WhatsAppWebhook] Failed to record nfm_reply submission:', err);
              }
            }

            const contactName =
              contactNameMap.get(from) || contacts?.[0]?.profile?.name || undefined;
            const tsSeconds = Number(message?.timestamp);
            const timestamp = Number.isFinite(tsSeconds) && tsSeconds > 0
              ? new Date(tsSeconds * 1000)
              : new Date();

            console.log('📩 [WhatsAppWebhook] Incoming message:', {
              from,
              id: message.id,
              type: extracted.type,
              text: extracted.body.slice(0, 80),
            });

            await whatsappBotService.handleIncomingWebhookMessage({
              waMessageId: message.id,
              phoneNumber: from,
              contactName,
              messageType: extracted.type,
              body: extracted.body,
              timestamp,
              rawPayload: message,
            });
          }
        }

        if (Array.isArray(value.statuses)) {
          for (const statusUpdate of value.statuses) {
            const firstErr = Array.isArray(statusUpdate?.errors) ? statusUpdate.errors[0] : null;
            const errMsg = formatWebhookStatusError(firstErr);

            console.log('📬 [WhatsAppWebhook] Status update:', {
              id: statusUpdate.id,
              status: statusUpdate.status,
              recipientId: statusUpdate.recipient_id,
              code: firstErr?.code || null,
              error: errMsg,
            });

            if (statusUpdate?.id && statusUpdate?.status) {
              await whatsappCampaignService.syncStatusFromWebhook(
                String(statusUpdate.id),
                String(statusUpdate.status),
                errMsg
              );
            }
          }
        }
      }
    }
  }
}

export const webhookController = new WebhookController();
