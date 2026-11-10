import {
  ClassSerializerInterceptor,
  INestApplication,
  ValidationPipe,
  VersioningType,
} from '@nestjs/common';
import { NestExpressApplication } from '@nestjs/platform-express';
import { Reflector } from '@nestjs/core';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import cookieParser from 'cookie-parser';
import { json, urlencoded } from 'express';
import helmet from 'helmet';
import { AppConfigService } from './config/app-config.service';

export const API_PREFIX = 'api';

/**
 * Applies every cross-cutting HTTP concern. Shared by main.ts and the e2e
 * tests so the tested app is configured exactly like the deployed one.
 */
export function configureApp(app: NestExpressApplication | INestApplication) {
  const config = app.get(AppConfigService);
  const express = app as NestExpressApplication;

  if (config.get('trustProxy')) express.set('trust proxy', 1);
  express.disable('x-powered-by');

  // The API serves JSON only, so the strictest CSP applies. Swagger UI is
  // served under /api/docs and needs inline styles/scripts.
  app.use((req: { path: string }, res: unknown, next: () => void) => {
    const isDocs = req.path.startsWith(`/${API_PREFIX}/docs`);
    return helmet({
      contentSecurityPolicy: isDocs
        ? {
            directives: {
              defaultSrc: ["'self'"],
              scriptSrc: ["'self'", "'unsafe-inline'"],
              styleSrc: ["'self'", "'unsafe-inline'"],
              imgSrc: ["'self'", 'data:'],
            },
          }
        : { directives: { defaultSrc: ["'none'"], frameAncestors: ["'none'"] } },
      crossOriginResourcePolicy: { policy: 'same-site' },
      hsts: config.isProduction ? { maxAge: 31536000, includeSubDomains: true } : false,
    })(req as never, res as never, next);
  });

  app.use(json({ limit: '1mb' }));
  app.use(urlencoded({ extended: false, limit: '100kb' }));
  app.use(cookieParser());

  app.enableCors({
    origin: config.get('corsOrigins'),
    credentials: true,
    methods: ['GET', 'POST', 'PATCH', 'PUT', 'DELETE'],
    allowedHeaders: ['Content-Type', 'Authorization', 'X-Request-Id'],
    exposedHeaders: ['X-Request-Id'],
    maxAge: 600,
  });

  app.setGlobalPrefix(API_PREFIX, { exclude: ['metrics'] });
  app.enableVersioning({ type: VersioningType.URI, defaultVersion: '1' });

  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
      transformOptions: { enableImplicitConversion: false },
      stopAtFirstError: false,
    }),
  );
  app.useGlobalInterceptors(new ClassSerializerInterceptor(app.get(Reflector)));
  app.enableShutdownHooks();

  if (config.get('swaggerEnabled')) {
    const document = SwaggerModule.createDocument(
      app,
      new DocumentBuilder()
        .setTitle('Wisely API')
        .setDescription(
          'REST API for Wisely. Browser clients authenticate with HttpOnly cookies set by ' +
            '/auth/login; API clients may send the access token as a Bearer header.',
        )
        .setVersion('1.0.0')
        .addBearerAuth()
        .addCookieAuth('wsl_refresh')
        .build(),
    );
    SwaggerModule.setup(`${API_PREFIX}/docs`, app, document, {
      jsonDocumentUrl: `${API_PREFIX}/docs/openapi.json`,
    });
  }

  return app;
}
