import { Request, Response, NextFunction } from 'express';
import { authService } from '../services/auth.service';
import { activityLogService } from '../services/activity-log.service';
import { UnauthorizedError } from '../utils/errors';

export class AuthController {
  async login(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const result = await authService.login(req.body);
      await activityLogService.recordFromRequest(req, {
        action: 'login',
        entityType: 'auth',
        entityId: result.admin.id,
        actorId: result.admin.id,
        actorName: result.admin.name,
        actorEmail: result.admin.email,
        status: 'success',
        summary: `Admin signed in: ${result.admin.email}`,
        metadata: { role: result.admin.role },
      });

      res.status(200).json({
        success: true,
        message: 'Authentication successful',
        data: result,
      });
    } catch (error: any) {
      await activityLogService.recordFromRequest(req, {
        action: 'login',
        entityType: 'auth',
        actorEmail: typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : null,
        status: 'failed',
        summary: `Failed login attempt: ${typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : 'unknown'}`,
        metadata: { reason: error?.message || 'Authentication failed' },
      });
      next(error);
    }
  }

  async getMe(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      if (!req.admin) {
        throw new UnauthorizedError('Authentication required');
      }
      const admin = await authService.getMe(req.admin.id);
      res.status(200).json({
        success: true,
        data: admin,
      });
    } catch (error) {
      next(error);
    }
  }

  async forgotPassword(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const result = await authService.requestPasswordReset(req.body);
      await activityLogService.recordFromRequest(req, {
        action: 'update',
        entityType: 'auth',
        actorEmail: typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : null,
        status: 'success',
        summary: `Password reset OTP requested for ${typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : 'unknown'}`,
      });

      res.status(200).json({
        success: true,
        message: `If an active admin account exists for this email, a 6-digit OTP has been sent (valid for ${result.expiresInMinutes} minutes).`,
        data: result,
      });
    } catch (error) {
      next(error);
    }
  }

  async verifyOtp(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const result = await authService.verifyResetOtp(req.body);
      res.status(200).json({
        success: true,
        message: 'OTP verified successfully.',
        data: result,
      });
    } catch (error) {
      next(error);
    }
  }

  async resetPassword(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const result = await authService.resetPassword(req.body);
      await activityLogService.recordFromRequest(req, {
        action: 'update',
        entityType: 'auth',
        actorEmail: typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : null,
        status: 'success',
        summary: `Admin password reset completed for ${typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : 'unknown'}`,
      });

      res.status(200).json({
        success: true,
        message: 'Password has been reset successfully. You can now sign in with your new password.',
        data: result,
      });
    } catch (error) {
      next(error);
    }
  }
}

export const authController = new AuthController();
