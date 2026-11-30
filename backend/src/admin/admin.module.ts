import { Module } from '@nestjs/common';
import { TenantsModule } from '../tenants/tenant.module';
import { AdminController } from './admin.controller';
import { AdminPhoneNumbersController } from './admin-phone-numbers.controller';

@Module({
  imports: [TenantsModule],
  controllers: [AdminController, AdminPhoneNumbersController],
})
export class AdminModule {}
