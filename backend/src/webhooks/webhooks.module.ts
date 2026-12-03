import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { WebhookEvent } from '../database/entities/webhook-event.entity';
import { TenantsModule } from '../tenants/tenant.module';
import { ClerkWebhookService } from './clerk/clerk-webhook.service';
import { ClerkWebhookController } from './clerk/clerk-webhook.controller';
import { RetellWebhookController } from './retell/retell-webhook.controller';
import { RetellWebhookService } from './retell/retell-webhook.service';
import { Call } from '../database/entities/call.entity';
import { Tenant } from '../database/entities/tenant.entity';
import { BullModule } from '@nestjs/bullmq';

@Module({
  imports: [
    TypeOrmModule.forFeature([WebhookEvent, Call, Tenant]),
    TenantsModule,
    BullModule.registerQueue({ name: 'retell-events' }),
  ],
  controllers: [ClerkWebhookController, RetellWebhookController],
  providers: [ClerkWebhookService, RetellWebhookService],
  exports: [TypeOrmModule],
})
export class WebhooksModule {}
