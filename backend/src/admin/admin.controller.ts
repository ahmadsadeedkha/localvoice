import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Logger,
  NotFoundException,
  Param,
  ParseUUIDPipe,
  Patch,
  Query,
} from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import { z } from 'zod';
import { type Principal } from '../auth/auth.types';
import { CurrentPrincipal, PlatformAdminOnly } from '../auth/decorators';
import { Tenant, TenantStatus } from '../database/entities/tenant.entity';
import { TenantsService } from '../tenants/tenants.service';

const statusSchema = z.object({ status: z.enum(TenantStatus) });

const toDto = (t: Tenant, phoneNumbers: string[] = []) => ({
  id: t.id,
  name: t.name,
  slug: t.slug,
  status: t.status,
  industry: t.industry,
  phoneNumbers,
  createdAt: t.createdAt,
});

@Controller('admin')
@PlatformAdminOnly()
export class AdminController {
  private readonly logger = new Logger(AdminController.name);

  constructor(
    private readonly tenants: TenantsService,
    @InjectDataSource() private readonly ds: DataSource,
  ) {}

  private async numbersByTenant(ids: string[]): Promise<Map<string, string[]>> {
    if (ids.length === 0) return new Map();
    const rows: { tenantId: string; numbers: string[] }[] = await this.ds.query(
      `SELECT tenant_id AS "tenantId", array_agg(e164 ORDER BY created_at) AS numbers
         FROM phone_numbers
        WHERE tenant_id = ANY($1::uuid[])
        GROUP BY tenant_id`,
      [ids],
    );
    return new Map(rows.map((r) => [r.tenantId, r.numbers]));
  }

  @Get('tenants')
  async list(@Query('limit') limit?: string, @Query('offset') offset?: string) {
    const take = Math.min(Math.max(Number(limit) || 25, 1), 100);
    const skip = Math.max(Number(offset) || 0, 0);
    const [items, total] = await this.tenants.findAllPaged(take, skip);
    const numbers = await this.numbersByTenant(items.map((t) => t.id));
    return {
      items: items.map((t) => toDto(t, numbers.get(t.id) ?? [])),
      total,
    };
  }

  @Patch('tenants/:id/status')
  async setStatus(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: unknown,
    @CurrentPrincipal() principal: Principal,
  ) {
    const parsed = statusSchema.safeParse(body);
    if (!parsed.success) throw new BadRequestException('Invalid status');

    const tenant = await this.tenants.setStatus(id, parsed.data.status);
    if (!tenant) throw new NotFoundException();

    // Replace with a proper audit_logs table later
    this.logger.log(
      `platform admin ${principal.userId} set tenant ${id} to ${tenant.status}`,
    );
    return toDto(tenant);
  }
}
