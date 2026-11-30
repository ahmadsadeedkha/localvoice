import { MigrationInterface, QueryRunner } from 'typeorm';

export class TelephonyCost1794840000000 implements MigrationInterface {
  name = 'TelephonyCost1794840000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "credit_ledger" ADD COLUMN "telephony_cost_cents" numeric(12,4)`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "credit_ledger" DROP COLUMN "telephony_cost_cents"`,
    );
  }
}
