import * as Sentry from '@sentry/node';

/**
 * Error tracking. Must be imported before anything else in main.ts.
 * No-op when SENTRY_DSN is unset, so local development and CI never send data.
 */
if (process.env.SENTRY_DSN) {
  Sentry.init({
    dsn: process.env.SENTRY_DSN,
    environment: process.env.NODE_ENV ?? 'development',
    release: process.env.APP_VERSION,
    tracesSampleRate: 0.1,
    sendDefaultPii: false,
    beforeSend(event) {
      if (event.request) {
        delete event.request.cookies;
        if (event.request.headers) {
          delete event.request.headers.cookie;
          delete event.request.headers.authorization;
        }
        delete event.request.data;
      }
      return event;
    },
  });
}
