import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { WebhookEvent } from '../database/entities/webhook-event.entity';
import { Tenant } from '../database/entities/tenant.entity';
import { TenantsModule } from '../tenants/tenant.module';
import { ClerkWebhookController } from './clerk/clerk-webhook.controller';
import { ClerkWebhookService } from './clerk/clerk-webhook.service';

@Module({
  imports: [TypeOrmModule.forFeature([WebhookEvent, Tenant]), TenantsModule],
  controllers: [ClerkWebhookController],
  providers: [ClerkWebhookService],
  exports: [TypeOrmModule],
})
export class WebhooksModule {}
