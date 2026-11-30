import {
  BadRequestException,
  Body,
  ConflictException,
  Controller,
  Delete,
  Get,
  HttpCode,
  Logger,
  NotFoundException,
  Param,
  ParseUUIDPipe,
  Post,
} from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import { z } from 'zod';
import { type Principal } from '../auth/auth.types';
import { CurrentPrincipal, PlatformAdminOnly } from '../auth/decorators';

const addSchema = z.object({
  e164: z.string().regex(/^\+[1-9]\d{6,14}$/),
  // telnyx: bought on Telnyx (its cost is billed per call); retell: bought inside Retell
  provider: z.enum(['telnyx', 'retell']),
});

@Controller('admin/tenants/:id/numbers')
@PlatformAdminOnly()
export class AdminPhoneNumbersController {
  private readonly logger = new Logger(AdminPhoneNumbersController.name);

  constructor(@InjectDataSource() private readonly ds: DataSource) {}

  private async tenantName(id: string): Promise<string> {
    const rows = await this.ds.query(`SELECT name FROM tenants WHERE id = $1`, [
      id,
    ]);
    if (rows.length === 0) throw new NotFoundException('Unknown business');
    return rows[0].name;
  }

  @Get()
  async list(@Param('id', ParseUUIDPipe) id: string) {
    const tenantName = await this.tenantName(id);
    const items = await this.ds.query(
      `SELECT id, e164, provider, created_at AS "createdAt"
         FROM phone_numbers WHERE tenant_id = $1 ORDER BY created_at`,
      [id],
    );
    return { tenantName, items };
  }

  @Post()
  async add(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: unknown,
    @CurrentPrincipal() principal: Principal,
  ) {
    await this.tenantName(id);
    const parsed = addSchema.safeParse(body);
    if (!parsed.success) {
      throw new BadRequestException(
        'Enter the number in international format, for example +15125550142, and choose a provider',
      );
    }
    const { e164, provider } = parsed.data;

    const taken = await this.ds.query(
      `SELECT t.name FROM phone_numbers p JOIN tenants t ON t.id = p.tenant_id
        WHERE p.e164 = $1`,
      [e164],
    );
    if (taken.length > 0) {
      throw new ConflictException(
        `${e164} is already assigned to ${taken[0].name}`,
      );
    }

    const rows = await this.ds
      .query(
        `INSERT INTO phone_numbers (tenant_id, e164, provider)
         VALUES ($1, $2, $3)
         RETURNING id, e164, provider, created_at AS "createdAt"`,
        [id, e164, provider],
      )
      .catch((e: { code?: string; driverError?: { code?: string } }) => {
        // two admins adding the same number at once
        if ((e.code ?? e.driverError?.code) === '23505') {
          throw new ConflictException(`${e164} is already assigned`);
        }
        throw e;
      });

    this.logger.log(
      `platform admin ${principal.userId} assigned ${e164} (${provider}) to tenant ${id}`,
    );
    return rows[0];
  }

  @Delete(':numberId')
  @HttpCode(200)
  async remove(
    @Param('id', ParseUUIDPipe) id: string,
    @Param('numberId', ParseUUIDPipe) numberId: string,
    @CurrentPrincipal() principal: Principal,
  ) {
    const rows = await this.ds.query(
      `DELETE FROM phone_numbers WHERE id = $1 AND tenant_id = $2 RETURNING e164`,
      [numberId, id],
    );
    if (rows.length === 0) throw new NotFoundException();
    this.logger.log(
      `platform admin ${principal.userId} removed ${rows[0].e164} from tenant ${id}`,
    );
    return { ok: true };
  }
}
