import { Module } from '@nestjs/common';
import { AppController } from './app.controller';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { TypeOrmModule } from '@nestjs/typeorm';
import { validateEnv } from './config/env';
import { TenantsModule } from './tenants/tenant.module';
import { WebhooksModule } from './webhooks/webhooks.module';
import { AuthModule } from './auth/auth.module';
import { AdminModule } from './admin/admin.module';
import { CallsModule } from './calls/calls.module';
import { ToolsModule } from './tools/tools.module';
import { DashboardModule } from './dashboard/dashboard.module';
import { BusinessModule } from './business/business.module';
import { CustomersModule } from './customers/customers.module';
import { MessagesModule } from './messages/messages.module';
import { QueueModule } from './queue/queue.module';
import { GoogleCalendarModule } from './integrations/google/google-calendar.module';
import { CalendarSyncModule } from './calendar-sync/calendar-sync.module';
import { BillingModule } from './billing/billing.module';
import { RetellModule } from './retell/retell.module';
import { PaymentsModule } from './payments/payments.module';
import { NotificationsModule } from './notifications/notifications.module';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      envFilePath: ['.env'],
      validate: validateEnv,
    }),
    TypeOrmModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({
        type: 'postgres',
        url: config.get<string>('DATABASE_URL'),
        ssl:
          config.get<string>('DB_SSL') === 'true'
            ? { rejectUnauthorized: false }
            : false,
        uuidExtension: 'pgcrypto',
        autoLoadEntities: true,
        synchronize: false,
      }),
    }),
    TenantsModule,
    WebhooksModule,
    AuthModule,
    AdminModule,
    CallsModule,
    ToolsModule,
    DashboardModule,
    BusinessModule,
    CustomersModule,
    MessagesModule,
    QueueModule,
    GoogleCalendarModule,
    CalendarSyncModule,
    BillingModule,
    RetellModule,
    PaymentsModule,
    NotificationsModule,
  ],
  controllers: [AppController],
})
export class AppModule {}
