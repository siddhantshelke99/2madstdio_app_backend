import fs from 'node:fs';
import path from 'node:path';
import { Router } from 'express';
import { authRoutes } from './auth.routes';
import { courseRoutes } from './course.routes';
import { studentRoutes } from './student.routes';
import { inquiryRoutes } from './inquiry.routes';
import { adminRoutes } from './admin.routes';
import { dashboardRoutes } from './dashboard.routes';
import { communicationRoutes } from './communication.routes';
import { webhookRoutes } from './webhook.routes';

const router = Router();

// Health check endpoint
router.get('/health', (_req, res) => {
  res.status(200).json({
    status: 'healthy',
    timestamp: new Date().toISOString(),
    service: '2NOMADS API v1',
  });
});

// Mount modular sub-routers
router.use('/auth', authRoutes);
router.use('/courses', courseRoutes);
router.use('/students', studentRoutes);
router.use('/inquiries', inquiryRoutes);
router.use('/admin', adminRoutes);
router.use('/dashboard', dashboardRoutes);
router.use('/communications', communicationRoutes);
router.use('/webhooks', webhookRoutes);

// Public read-only WhatsApp media preview/download route (UUID-named files)
router.get('/whatsapp-media/:filename', (req, res) => {
  const filename = path.basename(req.params.filename || '');
  if (!/^[a-zA-Z0-9._-]+$/.test(filename)) {
    res.status(400).json({ success: false, message: 'Invalid filename' });
    return;
  }
  const filePath = path.resolve(process.cwd(), 'uploads', 'whatsapp', filename);
  if (!fs.existsSync(filePath)) {
    res.status(404).json({ success: false, message: 'Media not found' });
    return;
  }
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Cache-Control', 'public, max-age=31536000');
  res.sendFile(filePath);
});

export const apiV1Routes = router;
