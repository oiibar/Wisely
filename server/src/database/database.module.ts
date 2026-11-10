import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AppConfigService } from '../config/app-config.service';
import { buildDataSourceOptions } from './typeorm.config';

@Module({
  imports: [
    TypeOrmModule.forRootAsync({
      inject: [AppConfigService],
      useFactory: (config: AppConfigService) => {
        const db = config.get('database');
        return {
          ...buildDataSourceOptions({
            url: db.url,
            ssl: db.ssl,
            poolMax: db.poolMax,
            caCert: db.caCert,
          }),
          autoLoadEntities: true,
          // Migrations are applied by an explicit step (npm run migration:run),
          // never implicitly on boot, so a bad migration cannot take the API down.
          migrationsRun: false,
        };
      },
    }),
  ],
})
export class DatabaseModule {}
