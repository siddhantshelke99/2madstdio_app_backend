import { AdminAttributes } from '../models/Admin';

export type AuthenticatedAdmin = Omit<
  AdminAttributes,
  'passwordHash' | 'otp' | 'otpExpiresAt' | 'otpAttempts'
>;

declare global {
  namespace Express {
    interface Request {
      admin?: AuthenticatedAdmin;
      rawBody?: Buffer;
    }
  }
}

export interface AuthenticatedRequest extends Express.Request {
  admin: AuthenticatedAdmin;
}
