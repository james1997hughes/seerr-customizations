import type { MigrationInterface, QueryRunner } from 'typeorm';

export class AddLetterboxdIntegration1798000000000 implements MigrationInterface {
  name = 'AddLetterboxdIntegration1798000000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "user_settings" ADD COLUMN "letterboxdUsername" varchar`
    );
    await queryRunner.query(
      `CREATE TABLE "letterboxd_cache" ("id" integer PRIMARY KEY AUTOINCREMENT NOT NULL, "key" varchar NOT NULL, "topSlug" varchar, "items" text NOT NULL DEFAULT ('[]'), "createdAt" datetime NOT NULL DEFAULT (CURRENT_TIMESTAMP), "updatedAt" datetime NOT NULL DEFAULT (CURRENT_TIMESTAMP), CONSTRAINT "UQ_letterboxd_cache_key" UNIQUE ("key"))`
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE "letterboxd_cache"`);
    await queryRunner.query(
      `ALTER TABLE "user_settings" DROP COLUMN "letterboxdUsername"`
    );
  }
}
