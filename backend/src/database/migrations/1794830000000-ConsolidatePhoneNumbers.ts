import { MigrationInterface, QueryRunner } from 'typeorm';

export class ConsolidatePhoneNumbers1794830000000 implements MigrationInterface {
  name = 'ConsolidatePhoneNumbers1794830000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      INSERT INTO phone_numbers (tenant_id, e164, provider)
      SELECT id, telnyx_number, 'telnyx' FROM tenants
       WHERE telnyx_number IS NOT NULL
      ON CONFLICT DO NOTHING
    `);
    await queryRunner.query(
      `DROP INDEX IF EXISTS "IDX_14155679883ea033db61400268"`,
    );
    await queryRunner.query(
      `ALTER TABLE "tenants" DROP COLUMN "telnyx_number"`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "tenants" ADD COLUMN "telnyx_number" varchar`,
    );
    await queryRunner.query(`
      UPDATE tenants t SET telnyx_number = (
        SELECT p.e164 FROM phone_numbers p
         WHERE p.tenant_id = t.id AND p.provider = 'telnyx'
         ORDER BY p.created_at LIMIT 1)
    `);
    await queryRunner.query(
      `CREATE UNIQUE INDEX "IDX_14155679883ea033db61400268" ON "tenants" ("telnyx_number")`,
    );
  }
}
