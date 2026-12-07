import { Router } from 'express';
import { webhookController } from '../controllers/webhook.controller';

const router = Router();

router.get('/whatsapp', (req, res) => {
  webhookController.verifyWhatsApp(req, res);
});

router.post('/whatsapp', (req, res) => {
  webhookController.handleWhatsAppEvent(req, res);
});

export const webhookRoutes = router;
