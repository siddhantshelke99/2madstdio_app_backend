import express, { Application } from 'express';
import cors from 'cors';
import helmet from 'helmet';
import morgan from 'morgan';
import './models'; // Register all models and associations
import { env, getAllowedCorsOrigins } from './config/env';
import { apiV1Routes } from './routes';
import { errorHandler } from './middlewares/error.middleware';
import { notFoundHandler } from './middlewares/not-found.middleware';
import { apiRateLimiter } from './middlewares/rate-limit.middleware';

export const createApp = (): Application => {
  const app = express();

  // Respect X-Forwarded-For from nginx reverse proxy for accurate IP rate limiting & logs
  app.set('trust proxy', 1);
  app.disable('x-powered-by');

  // Security headers
  app.use(helmet());

  // CORS configuration (restricts wildcard `*` in production)
  const allowedOrigins = getAllowedCorsOrigins();

  const corsOptions = {
    origin: allowedOrigins,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization'],
    credentials: allowedOrigins !== '*',
    optionsSuccessStatus: 204,
  };

  app.use(cors(corsOptions));
  app.options('*', cors(corsOptions));

  // Request logging
  if (env.NODE_ENV !== 'test') {
    app.use(morgan(env.NODE_ENV === 'development' ? 'dev' : 'combined'));
  }

  // Allow larger payloads specifically for WhatsApp media uploads
  app.use('/api/v1/admin/whatsapp/media/upload', express.json({ limit: '24mb' }));

  // Body parsing (capture rawBody for Meta webhook signature verification)
  app.use(
    express.json({
      limit: '2mb',
      verify: (req, _res, buf) => {
        (req as express.Request).rawBody = buf;
      },
    })
  );
  app.use(express.urlencoded({ extended: true, limit: '2mb' }));

  // Root welcome endpoint
  app.get('/', (_req, res) => {
    res.status(200).json({
      name: '2NOMADS Transportation Design Studio & Academy API',
      version: '1.0.0',
      description: 'REST API for Studio Services, Academy Courses, Student Registrations, and Admin Management',
      docs: '/api/v1/health',
    });
  });

  // Mount API v1 with baseline IP rate limiting
  app.use('/api/v1', apiRateLimiter, apiV1Routes);

  // Unhandled routes
  app.use(notFoundHandler);

  // Centralized Error Handling Middleware
  app.use(errorHandler);

  return app;
};
