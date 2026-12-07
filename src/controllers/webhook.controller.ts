import crypto from 'crypto';
import { Request, Response } from 'express';
import { env } from '../config/env';

export class WebhookController {
  private safeCompare(a: string, b: string): boolean {
    const bufA = Buffer.from(a);
    const bufB = Buffer.from(b);
    if (bufA.length !== bufB.length) return false;
    return crypto.timingSafeEqual(bufA, bufB);
  }

  private verifySignature(rawBody: Buffer | undefined, signatureHeader: string | undefined, appSecret: string): boolean {
    if (!rawBody || !signatureHeader || !signatureHeader.startsWith('sha256=')) {
      return false;
    }
    const expected = `sha256=${crypto.createHmac('sha256', appSecret).update(rawBody).digest('hex')}`;
    return this.safeCompare(signatureHeader, expected);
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
    if (payload?.object === 'whatsapp_business_account' && Array.isArray(payload.entry)) {
      for (const entry of payload.entry) {
        const changes = Array.isArray(entry?.changes) ? entry.changes : [];
        for (const change of changes) {
          const value = change?.value;
          if (!value) continue;

          if (Array.isArray(value.messages)) {
            for (const message of value.messages) {
              console.log('📩 [WhatsAppWebhook] Incoming message:', {
                from: message.from,
                id: message.id,
                type: message.type,
                timestamp: message.timestamp,
                text: message.text?.body,
              });
            }
          }

          if (Array.isArray(value.statuses)) {
            for (const statusUpdate of value.statuses) {
              console.log('📬 [WhatsAppWebhook] Status update:', {
                id: statusUpdate.id,
                status: statusUpdate.status,
                recipientId: statusUpdate.recipient_id,
                timestamp: statusUpdate.timestamp,
                errors: statusUpdate.errors,
              });
            }
          }
        }
      }
    }

    res.status(200).send('EVENT_RECEIVED');
  }
}

export const webhookController = new WebhookController();
