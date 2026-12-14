import { Router } from 'express';
import { authController } from '../controllers/auth.controller';
import { validateBody } from '../middlewares/validation.middleware';
import {
  forgotPasswordSchema,
  loginSchema,
  resetPasswordSchema,
  verifyOtpSchema,
} from '../validations/auth.validation';
import { authenticateJWT } from '../middlewares/auth.middleware';
import { authRateLimiter } from '../middlewares/rate-limit.middleware';

const router = Router();

router.post('/login', authRateLimiter, validateBody(loginSchema), (req, res, next) => {
  authController.login(req, res, next);
});

router.post('/forgot-password', authRateLimiter, validateBody(forgotPasswordSchema), (req, res, next) => {
  authController.forgotPassword(req, res, next);
});

router.post('/verify-otp', authRateLimiter, validateBody(verifyOtpSchema), (req, res, next) => {
  authController.verifyOtp(req, res, next);
});

router.post('/reset-password', authRateLimiter, validateBody(resetPasswordSchema), (req, res, next) => {
  authController.resetPassword(req, res, next);
});

router.get('/me', authenticateJWT, (req, res, next) => {
  authController.getMe(req, res, next);
});

export const authRoutes = router;
