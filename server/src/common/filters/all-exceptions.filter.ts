import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import * as Sentry from '@sentry/node';
import { Request, Response } from 'express';
import { QueryFailedError } from 'typeorm';

/** Shape of every error body the API returns. Documented in docs/api.md. */
export interface ErrorResponseBody {
  statusCode: number;
  error: string;
  message: string | string[];
  path: string;
  requestId?: string;
  timestamp: string;
}

/**
 * Normalises every error into one JSON shape and makes sure database driver
 * errors never leak SQL or connection details to the client.
 */
@Catch()
export class AllExceptionsFilter implements ExceptionFilter {
  private readonly logger = new Logger(AllExceptionsFilter.name);

  catch(exception: unknown, host: ArgumentsHost) {
    const ctx = host.switchToHttp();
    const response = ctx.getResponse<Response>();
    const request = ctx.getRequest<Request>();
    const requestId = request.id as string | undefined;

    const { status, error, message } = this.describe(exception);

    if (status >= 500) {
      this.logger.error(
        { requestId, method: request.method, url: request.originalUrl, status },
        exception instanceof Error ? exception.stack : String(exception),
      );
      Sentry.captureException(exception, { tags: { requestId } });
    }

    const body: ErrorResponseBody = {
      statusCode: status,
      error,
      message,
      path: request.originalUrl,
      requestId,
      timestamp: new Date().toISOString(),
    };

    response.status(status).json(body);
  }

  private describe(exception: unknown): {
    status: number;
    error: string;
    message: string | string[];
  } {
    if (exception instanceof HttpException) {
      const status = exception.getStatus();
      const res = exception.getResponse();
      if (typeof res === 'string') {
        return { status, error: HttpStatus[status] ?? 'Error', message: res };
      }
      const obj = res as { error?: string; message?: string | string[] };
      return {
        status,
        error: obj.error ?? HttpStatus[status] ?? 'Error',
        message: obj.message ?? exception.message,
      };
    }

    if (exception instanceof QueryFailedError) {
      const code = (exception as QueryFailedError & { code?: string }).code;
      if (code === '23505') {
        return {
          status: HttpStatus.CONFLICT,
          error: 'Conflict',
          message: 'Resource already exists',
        };
      }
      if (code === '23503' || code === '23514') {
        return {
          status: HttpStatus.BAD_REQUEST,
          error: 'Bad Request',
          message: 'Request violates a data constraint',
        };
      }
    }

    return {
      status: HttpStatus.INTERNAL_SERVER_ERROR,
      error: 'Internal Server Error',
      message: 'Something went wrong',
    };
  }
}
