import { ConfigService } from '@nestjs/config';
import { AppConfig } from './configuration';

/**
 * Strongly-typed accessor so feature modules never touch process.env or
 * string keys directly.
 *
 * Kept apart from config.module.ts: that file calls ConfigModule.forRoot()
 * at import time, which validates the environment. Unit tests that only need
 * this type must not trigger that validation.
 */
export class AppConfigService {
  constructor(private readonly config: ConfigService<AppConfig, true>) {}

  get<K extends keyof AppConfig>(key: K): AppConfig[K] {
    return this.config.get(key, { infer: true });
  }

  get isProduction(): boolean {
    return this.get('env') === 'production';
  }
}
