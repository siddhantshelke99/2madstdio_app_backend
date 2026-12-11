import bcrypt from 'bcryptjs';
import crypto from 'crypto';
import { adminRepository } from '../repositories/admin.repository';
import { signToken } from '../utils/jwt';
import {
  AppError,
  BadRequestError,
  UnauthorizedError,
  NotFoundError,
  ForbiddenError,
} from '../utils/errors';
import {
  ForgotPasswordInput,
  LoginInput,
  ResetPasswordInput,
  VerifyOtpInput,
} from '../validations/auth.validation';
import { Admin } from '../models/Admin';
import { AuthenticatedAdmin } from '../types/express';
import { env } from '../config/env';
import { emailService } from './email.service';

const OTP_EXPIRY_MINUTES = 10;
const MAX_OTP_ATTEMPTS = 5;

export class AuthService {
  private sanitizeAdmin(admin: Admin): AuthenticatedAdmin {
    return {
      id: admin.id,
      name: admin.name,
      email: admin.email,
      role: admin.role,
      isActive: admin.isActive,
      createdAt: admin.createdAt,
      updatedAt: admin.updatedAt,
    };
  }

  private hashOtp(adminId: string, otp: string): string {
    return crypto.createHmac('sha256', env.JWT_SECRET).update(`${adminId}:${otp}`).digest('hex');
  }

  private async clearOtpState(admin: Admin): Promise<void> {
    await admin.update({
      otp: null,
      otpExpiresAt: null,
      otpAttempts: 0,
    });
  }

  private async verifyOtpOrThrow(admin: Admin, otp: string): Promise<void> {
    if (!admin.otp || !admin.otpExpiresAt) {
      throw new BadRequestError('No active OTP found. Please request a new reset code.');
    }

    if (admin.otpExpiresAt.getTime() <= Date.now()) {
      await this.clearOtpState(admin);
      throw new BadRequestError('OTP has expired. Please request a new reset code.');
    }

    if (admin.otpAttempts >= MAX_OTP_ATTEMPTS) {
      await this.clearOtpState(admin);
      throw new BadRequestError('Too many invalid OTP attempts. Please request a new reset code.');
    }

    const storedBuf = Buffer.from(admin.otp, 'hex');
    const expectedBuf = Buffer.from(this.hashOtp(admin.id, otp), 'hex');
    const isMatch =
      storedBuf.length > 0 &&
      storedBuf.length === expectedBuf.length &&
      crypto.timingSafeEqual(storedBuf, expectedBuf);

    if (!isMatch) {
      const nextAttempts = admin.otpAttempts + 1;
      if (nextAttempts >= MAX_OTP_ATTEMPTS) {
        await this.clearOtpState(admin);
        throw new BadRequestError('Too many invalid OTP attempts. Please request a new reset code.');
      }

      await admin.update({ otpAttempts: nextAttempts });
      throw new BadRequestError('Invalid OTP code. Please check your email and try again.');
    }
  }

  async login(input: LoginInput): Promise<{
    token: string;
    admin: AuthenticatedAdmin;
  }> {
    const admin = await adminRepository.findByEmail(input.email);

    if (!admin) {
      throw new UnauthorizedError('Invalid email or password');
    }

    if (!admin.isActive) {
      throw new ForbiddenError('This admin account is deactivated');
    }

    const isMatch = await bcrypt.compare(input.password, admin.passwordHash);
    if (!isMatch) {
      throw new UnauthorizedError('Invalid email or password');
    }

    const token = signToken({
      id: admin.id,
      email: admin.email,
      role: admin.role,
    });

    return {
      token,
      admin: this.sanitizeAdmin(admin),
    };
  }

  async getMe(adminId: string): Promise<AuthenticatedAdmin> {
    const admin = await adminRepository.findById(adminId);
    if (!admin) {
      throw new NotFoundError('Admin profile not found');
    }

    return this.sanitizeAdmin(admin);
  }

  async requestPasswordReset(input: ForgotPasswordInput): Promise<{
    sent: boolean;
    expiresInMinutes: number;
  }> {
    const admin = await adminRepository.findByEmail(input.email);

    // Avoid account enumeration if email does not exist or is inactive
    if (!admin || !admin.isActive) {
      return {
        sent: true,
        expiresInMinutes: OTP_EXPIRY_MINUTES,
      };
    }

    const otp = crypto.randomInt(100000, 1000000).toString();
    const otpHash = this.hashOtp(admin.id, otp);
    const otpExpiresAt = new Date(Date.now() + OTP_EXPIRY_MINUTES * 60 * 1000);

    await admin.update({
      otp: otpHash,
      otpExpiresAt,
      otpAttempts: 0,
    });

    const html = emailService.renderAdminForgotPasswordOtp({
      adminName: admin.name,
      email: admin.email,
      otp,
      expiresInMinutes: OTP_EXPIRY_MINUTES,
    });

    const sendResult = await emailService.sendEmail({
      to: admin.email,
      subject: '2NOMADS Admin Portal — Password Reset OTP',
      html,
      text: `Your 2NOMADS Admin Portal password reset OTP is ${otp}. This code expires in ${OTP_EXPIRY_MINUTES} minutes.`,
    });

    if (!sendResult.success) {
      await this.clearOtpState(admin);
      throw new AppError(
        'Failed to deliver OTP email. Please verify SMTP configuration or try again shortly.',
        503
      );
    }

    return {
      sent: true,
      expiresInMinutes: OTP_EXPIRY_MINUTES,
    };
  }

  async verifyResetOtp(input: VerifyOtpInput): Promise<{ valid: boolean }> {
    const admin = await adminRepository.findByEmail(input.email);
    if (!admin || !admin.isActive) {
      throw new BadRequestError('Invalid or expired OTP code.');
    }

    await this.verifyOtpOrThrow(admin, input.otp);
    return { valid: true };
  }

  async resetPassword(input: ResetPasswordInput): Promise<{ reset: boolean }> {
    const admin = await adminRepository.findByEmail(input.email);
    if (!admin || !admin.isActive) {
      throw new BadRequestError('Invalid or expired OTP code.');
    }

    await this.verifyOtpOrThrow(admin, input.otp);

    const passwordHash = await bcrypt.hash(input.newPassword, 12);
    await admin.update({
      passwordHash,
      otp: null,
      otpExpiresAt: null,
      otpAttempts: 0,
    });

    return { reset: true };
  }
}

export const authService = new AuthService();
