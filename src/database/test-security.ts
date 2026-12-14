import assert from 'node:assert/strict';
import {
  DEFAULT_JWT_SECRET,
  getAllowedCorsOrigins,
  validateProductionSecurityConfig,
} from '../config/env';
import { createRateLimiter } from '../middlewares/rate-limit.middleware';

const createMockRes = () => {
  const headers: Record<string, string> = {};
  let statusCode = 200;
  let body: any = null;
  return {
    headers,
    get statusCode() {
      return statusCode;
    },
    get body() {
      return body;
    },
    setHeader(name: string, value: string) {
      headers[name] = value;
    },
    status(code: number) {
      statusCode = code;
      return this;
    },
    json(payload: any) {
      body = payload;
      return this;
    },
  };
};

const run = () => {
  // 1. CORS hardening in production vs development
  assert.deepEqual(
    getAllowedCorsOrigins({ NODE_ENV: 'production', CORS_ORIGIN: '*' }),
    ['https://2nomadstudio.com', 'https://www.2nomadstudio.com']
  );
  assert.equal(getAllowedCorsOrigins({ NODE_ENV: 'development', CORS_ORIGIN: '*' }), '*');
  assert.deepEqual(
    getAllowedCorsOrigins({
      NODE_ENV: 'production',
      CORS_ORIGIN: 'https://2nomadstudio.com, https://www.2nomadstudio.com',
    }),
    ['https://2nomadstudio.com', 'https://www.2nomadstudio.com']
  );

  // 2. Production security validation catches weak/default JWT secrets and warns on missing app secret
  assert.throws(
    () =>
      validateProductionSecurityConfig({
        NODE_ENV: 'production',
        JWT_SECRET: DEFAULT_JWT_SECRET,
        CORS_ORIGIN: 'https://2nomadstudio.com',
        WHATSAPP_MOCK_MODE: false,
        WHATSAPP_APP_SECRET: 'valid_app_secret',
        WHATSAPP_WEBHOOK_VERIFY_TOKEN: 'verify_token_long_enough',
      }),
    /Insecure JWT_SECRET/
  );

  assert.throws(
    () =>
      validateProductionSecurityConfig({
        NODE_ENV: 'production',
        JWT_SECRET: 'too_short',
        CORS_ORIGIN: 'https://2nomadstudio.com',
        WHATSAPP_MOCK_MODE: false,
        WHATSAPP_APP_SECRET: 'valid_app_secret',
        WHATSAPP_WEBHOOK_VERIFY_TOKEN: 'verify_token_long_enough',
      }),
    /Insecure JWT_SECRET/
  );

  const warnings = validateProductionSecurityConfig({
    NODE_ENV: 'production',
    JWT_SECRET: 'a'.repeat(64),
    CORS_ORIGIN: '*',
    WHATSAPP_MOCK_MODE: false,
    WHATSAPP_APP_SECRET: '',
    WHATSAPP_WEBHOOK_VERIFY_TOKEN: 'short',
  });
  assert.equal(warnings.length, 3);

  const cleanWarnings = validateProductionSecurityConfig({
    NODE_ENV: 'production',
    JWT_SECRET: 'a'.repeat(64),
    CORS_ORIGIN: 'https://2nomadstudio.com',
    WHATSAPP_MOCK_MODE: false,
    WHATSAPP_APP_SECRET: 'meta_app_secret_123456',
    WHATSAPP_WEBHOOK_VERIFY_TOKEN: 'verify_token_at_least_16_chars',
  });
  assert.deepEqual(cleanWarnings, []);

  // 3. Rate limiter enforces limit per IP and skips excluded paths
  const limiter = createRateLimiter({
    windowMs: 60_000,
    maxRequests: 2,
    keyPrefix: 'test-auth',
    skip: (req) => req.path.startsWith('/webhooks'),
  });

  let nextCount = 0;
  const next = () => {
    nextCount += 1;
  };

  const res1 = createMockRes();
  limiter({ ip: '1.2.3.4', path: '/login' } as any, res1 as any, next);
  assert.equal(nextCount, 1);
  assert.equal(res1.headers['RateLimit-Remaining'], '1');

  const res2 = createMockRes();
  limiter({ ip: '1.2.3.4', path: '/login' } as any, res2 as any, next);
  assert.equal(nextCount, 2);
  assert.equal(res2.headers['RateLimit-Remaining'], '0');

  const res3 = createMockRes();
  limiter({ ip: '1.2.3.4', path: '/login' } as any, res3 as any, next);
  assert.equal(nextCount, 2);
  assert.equal(res3.statusCode, 429);
  assert.ok(res3.headers['Retry-After']);

  // Different IP is unaffected
  const resOtherIp = createMockRes();
  limiter({ ip: '5.6.7.8', path: '/login' } as any, resOtherIp as any, next);
  assert.equal(nextCount, 3);

  // Skipped path bypasses limiter
  const resWebhook = createMockRes();
  limiter({ ip: '1.2.3.4', path: '/webhooks/whatsapp' } as any, resWebhook as any, next);
  assert.equal(nextCount, 4);

  console.log('✅ All backend security tests passed.');
};

run();
