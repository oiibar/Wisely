import { Module } from '@nestjs/common';
import { MailService } from './mail.service';
import { MAIL_TRANSPORT, createMailTransport } from './mail.transport';
import { AppConfigService } from '../config/app-config.service';

@Module({
  providers: [
    {
      provide: MAIL_TRANSPORT,
      inject: [AppConfigService],
      useFactory: (config: AppConfigService) => createMailTransport(config.get('mail')),
    },
    MailService,
  ],
  exports: [MailService],
})
export class MailModule {}
