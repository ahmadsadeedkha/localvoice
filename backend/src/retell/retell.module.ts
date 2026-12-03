import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { TypeOrmModule } from '@nestjs/typeorm';
import { BullModule } from '@nestjs/bullmq';
import { BillingModule } from '../billing/billing.module';
import { Call } from '../database/entities/call.entity';
import { Tenant } from '../database/entities/tenant.entity';
import { WebhookEvent } from '../database/entities/webhook-event.entity';
import { RetellEventsProcessor } from './retell-events.processor';
import { RetellInboundController } from './retell-inbound.controller';
import { RetellWebhookController } from './retell-webhook.controller';
import { RetellWebhookService } from './retell-webhook.service';

/**
 * Everything that talks to Retell: the inbound-call gate, the signed webhook
 * receiver, and the queue worker that records calls and charges for them.
 */
@Module({
  imports: [
    ConfigModule,
    TypeOrmModule.forFeature([WebhookEvent, Call, Tenant]),
    BullModule.registerQueue(
      { name: 'retell-events' },
      { name: 'notifications' },
    ),
    BillingModule,
  ],
  controllers: [RetellInboundController, RetellWebhookController],
  providers: [RetellWebhookService, RetellEventsProcessor],
})
export class RetellModule {}
