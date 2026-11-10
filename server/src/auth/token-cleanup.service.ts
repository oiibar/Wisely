import { Injectable, Logger, OnApplicationBootstrap, OnApplicationShutdown } from '@nestjs/common';
import { AppConfigService } from '../config/app-config.service';
import { TokensService } from './tokens.service';

const INTERVAL_MS = 6 * 60 * 60 * 1000;

/**
 * Deletes tokens that expired more than a day ago, every six hours.
 *
 * An in-process timer is enough at this scale: the delete is idempotent, so
 * running it on several instances at once is harmless. A dedicated job runner
 * would only be justified with more, or non-idempotent, background work.
 */
@Injectable()
export class TokenCleanupService implements OnApplicationBootstrap, OnApplicationShutdown {
  private readonly logger = new Logger(TokenCleanupService.name);
  private timer?: NodeJS.Timeout;

  constructor(
    private readonly tokens: TokensService,
    private readonly config: AppConfigService,
  ) {}

  onApplicationBootstrap() {
    if (this.config.get('env') === 'test') return;
    this.timer = setInterval(() => void this.run(), INTERVAL_MS);
    this.timer.unref();
  }

  onApplicationShutdown() {
    if (this.timer) clearInterval(this.timer);
  }

  async run(): Promise<number> {
    try {
      const removed = await this.tokens.purgeExpired();
      if (removed > 0) this.logger.log(`Purged ${removed} expired auth tokens`);
      return removed;
    } catch (error) {
      this.logger.error('Token cleanup failed', (error as Error).stack);
      return 0;
    }
  }
}
