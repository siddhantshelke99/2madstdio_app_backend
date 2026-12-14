import { Router } from 'express';
import { inquiryController } from '../controllers/inquiry.controller';
import { validateBody } from '../middlewares/validation.middleware';
import { publicSubmissionRateLimiter } from '../middlewares/rate-limit.middleware';
import { createInquirySchema } from '../validations/inquiry.validation';

const router = Router();

// Public inquiry creation endpoint (rate-limited against form spam)
router.post('/', publicSubmissionRateLimiter, validateBody(createInquirySchema), (req, res, next) => {
  inquiryController.create(req, res, next);
});

export const inquiryRoutes = router;
