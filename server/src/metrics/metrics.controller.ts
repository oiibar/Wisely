import { Controller, Get, Header, NotFoundException, VERSION_NEUTRAL } from '@nestjs/common';
import { ApiExcludeController } from '@nestjs/swagger';
import { SkipThrottle } from '@nestjs/throttler';
import { AppConfigService } from '../config/app-config.service';
import { MetricsService } from './metrics.service';

/**
 * Prometheus scrape endpoint. Not part of the public API surface: in
 * production the reverse proxy must not expose /metrics to the internet
 * (see infrastructure/caddy/Caddyfile).
 */
@ApiExcludeController()
@SkipThrottle()
@Controller({ path: 'metrics', version: VERSION_NEUTRAL })
export class MetricsController {
  constructor(
    private readonly metrics: MetricsService,
    private readonly config: AppConfigService,
  ) {}

  @Get()
  @Header('Content-Type', 'text/plain; version=0.0.4; charset=utf-8')
  async scrape(): Promise<string> {
    if (!this.config.get('metricsEnabled')) throw new NotFoundException();
    return this.metrics.render();
  }
}
