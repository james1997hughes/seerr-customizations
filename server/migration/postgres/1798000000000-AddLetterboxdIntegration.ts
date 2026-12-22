import type { MigrationInterface, QueryRunner } from 'typeorm';

export class AddLetterboxdIntegration1798000000000 implements MigrationInterface {
  name = 'AddLetterboxdIntegration1798000000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "user_settings" ADD "letterboxdUsername" character varying`
    );
    await queryRunner.query(
      `CREATE TABLE "letterboxd_cache" ("id" SERIAL NOT NULL, "key" character varying NOT NULL, "topSlug" character varying, "items" text NOT NULL DEFAULT '[]', "createdAt" TIMESTAMP NOT NULL DEFAULT now(), "updatedAt" TIMESTAMP NOT NULL DEFAULT now(), CONSTRAINT "UQ_letterboxd_cache_key" UNIQUE ("key"), CONSTRAINT "PK_letterboxd_cache_id" PRIMARY KEY ("id"))`
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE "letterboxd_cache"`);
    await queryRunner.query(
      `ALTER TABLE "user_settings" DROP COLUMN "letterboxdUsername"`
    );
  }
}
