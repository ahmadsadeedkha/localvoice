import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { TypeOrmModule } from '@nestjs/typeorm';
import { BullModule } from '@nestjs/bullmq';
import { CreditLedger } from '../database/entities/credit-ledger.entity';
import { Invoice } from '../database/entities/invoice.entity';
import { PricingMarginChange } from '../database/entities/pricing-margin-change.entity';
import { TenantWallet } from '../database/entities/tenant-wallet.entity';
import { BillingController } from './billing.controller';
import { AdminInvoicesController } from './invoices/admin-invoices.controller';
import { BillingJobsProcessor } from './invoices/billing-jobs.processor';
import { BillingSchedulerService } from './invoices/billing-scheduler.service';
import { InvoicesService } from './invoices/invoices.service';
import { AdminPricingController } from './pricing/admin-pricing.controller';
import { PricingService } from './pricing/pricing.service';
import { TelnyxCostService } from './pricing/telnyx-cost.service';
import { AdminBillingController } from './wallet/admin-billing.controller';
import { BillingSettingsService } from './wallet/billing-settings.service';
import { WalletService } from './wallet/wallet.service';

@Module({
  imports: [
    ConfigModule,
    TypeOrmModule.forFeature([
      TenantWallet,
      CreditLedger,
      Invoice,
      PricingMarginChange,
    ]),
    BullModule.registerQueue(
      { name: 'notifications' },
      { name: 'billing-jobs' },
    ),
  ],
  controllers: [
    AdminBillingController,
    AdminInvoicesController,
    BillingController,
    AdminPricingController,
  ],
  providers: [
    BillingJobsProcessor,
    BillingSchedulerService,
    BillingSettingsService,
    InvoicesService,
    WalletService,
    PricingService,
    TelnyxCostService,
  ],
  exports: [WalletService, InvoicesService, PricingService, TelnyxCostService],
})
export class BillingModule {}
