import dotenv from 'dotenv';
import path from 'path';
import { z } from 'zod';

dotenv.config({ path: path.resolve(__dirname, '../../.env') });

export const DEFAULT_JWT_SECRET = 'nomads_super_secret_jwt_key_2026_design_academy';
const PRODUCTION_FALLBACK_ORIGINS = ['https://2nomadstudio.com', 'https://www.2nomadstudio.com'];

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'production', 'test']).default('development'),
  PORT: z.string().default('5050').transform((val) => parseInt(val, 10)),
  DB_HOST: z.string().default('localhost'),
  DB_PORT: z.string().default('5432').transform((val) => parseInt(val, 10)),
  DB_NAME: z.string().default('nomads_db'),
  DB_USER: z.string().default('postgres'),
  DB_PASSWORD: z.string().default('root'),
  DB_LOGGING: z.string().default('false').transform((val) => val === 'true'),
  JWT_SECRET: z.string().default(DEFAULT_JWT_SECRET),
  JWT_EXPIRES_IN: z.string().default('7d'),
  CORS_ORIGIN: z.string().default('*'),
  DEFAULT_ADMIN_EMAIL: z.string().email().default('dkoren@2nomadstudio.com'),
  DEFAULT_ADMIN_PASSWORD: z.string().default(''),
  DEFAULT_ADMIN_NAME: z.string().default('R Donshong Koren (Admin)'),

  // Email / SMTP Configuration
  SMTP_HOST: z.string().default('smtp.gmail.com'),
  SMTP_PORT: z.string().default('587').transform((val) => parseInt(val, 10)),
  SMTP_USER: z.string().default(''),
  SMTP_PASS: z.string().default(''),
  SMTP_FROM: z.string().default('2NOMADS Studio & Academy <dkoren@2nomadstudio.com>'),
  SMTP_MOCK_MODE: z.string().default('true').transform((val) => val === 'true'),
  ADMIN_NOTIFICATION_EMAIL: z.string().default('dk@2nomadstudio.com'),

  // WhatsApp Meta Cloud API Configuration
  WHATSAPP_PHONE_NUMBER_ID: z.string().default(''),
  WHATSAPP_WABA_ID: z.string().default(''),
  WHATSAPP_ACCESS_TOKEN: z.string().default(''),
  WHATSAPP_API_VERSION: z.string().default('v21.0'),
  WHATSAPP_MOCK_MODE: z.string().default('true').transform((val) => val === 'true'),
  WHATSAPP_WEBHOOK_VERIFY_TOKEN: z.string().default(''),
  WHATSAPP_APP_SECRET: z.string().default(''),

  // Optional AI Chatbot Provider Keys (can also be configured in Admin Portal)
  GEMINI_API_KEY: z.string().default(''),
  OPENAI_API_KEY: z.string().default(''),
});

const parsedEnv = envSchema.safeParse(process.env);

if (!parsedEnv.success) {
  console.error('❌ Invalid environment configuration:', parsedEnv.error.format());
  process.exit(1);
}

export const env = parsedEnv.data;

export type RuntimeSecurityEnv = Pick<
  typeof env,
  | 'NODE_ENV'
  | 'JWT_SECRET'
  | 'CORS_ORIGIN'
  | 'WHATSAPP_MOCK_MODE'
  | 'WHATSAPP_APP_SECRET'
  | 'WHATSAPP_WEBHOOK_VERIFY_TOKEN'
>;

/**
 * Resolve allowed CORS origins, refusing wildcard `*` when running in production.
 */
export function getAllowedCorsOrigins(
  config: Pick<RuntimeSecurityEnv, 'NODE_ENV' | 'CORS_ORIGIN'> = env
): string[] | '*' {
  if (config.CORS_ORIGIN.trim() === '*') {
    return config.NODE_ENV === 'production' ? [...PRODUCTION_FALLBACK_ORIGINS] : '*';
  }
  const parsed = config.CORS_ORIGIN.split(',')
    .map((origin) => origin.trim())
    .filter(Boolean);
  if (parsed.length === 0 && config.NODE_ENV === 'production') {
    return [...PRODUCTION_FALLBACK_ORIGINS];
  }
  return parsed.length > 0 ? parsed : '*';
}

/**
 * Validate production security invariants and return non-fatal warnings for startup logging.
 */
export function validateProductionSecurityConfig(
  config: RuntimeSecurityEnv = env
): string[] {
  if (config.NODE_ENV !== 'production') {
    return [];
  }

  if (
    !config.JWT_SECRET ||
    config.JWT_SECRET === DEFAULT_JWT_SECRET ||
    config.JWT_SECRET.startsWith('YOUR_') ||
    config.JWT_SECRET.length < 32
  ) {
    throw new Error(
      'Insecure JWT_SECRET in production. Run "npm run secret:generate" and set a 32+ char JWT_SECRET in .env.'
    );
  }

  const warnings: string[] = [];

  if (config.CORS_ORIGIN.trim() === '*') {
    warnings.push(
      `CORS_ORIGIN is set to "*" in production; restricting allowed origins to ${PRODUCTION_FALLBACK_ORIGINS.join(', ')}.`
    );
  }

  if (!config.WHATSAPP_MOCK_MODE && !config.WHATSAPP_APP_SECRET.trim()) {
    warnings.push(
      'WHATSAPP_APP_SECRET is empty in production; Meta webhook X-Hub-Signature-256 verification is disabled.'
    );
  }

  if (!config.WHATSAPP_MOCK_MODE && config.WHATSAPP_WEBHOOK_VERIFY_TOKEN.trim().length < 16) {
    warnings.push(
      'WHATSAPP_WEBHOOK_VERIFY_TOKEN is missing or shorter than 16 characters.'
    );
  }

  return warnings;
}
