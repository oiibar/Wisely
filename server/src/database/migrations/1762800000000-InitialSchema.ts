import { MigrationInterface, QueryRunner } from 'typeorm';

export class InitialSchema1762800000000 implements MigrationInterface {
  name = 'InitialSchema1762800000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`CREATE EXTENSION IF NOT EXISTS "pgcrypto"`);

    await queryRunner.query(`
      CREATE TABLE "users" (
        "id"                uuid NOT NULL DEFAULT gen_random_uuid(),
        "email"             varchar(254) NOT NULL,
        "username"          varchar(20) NOT NULL,
        "password_hash"     varchar(255) NOT NULL,
        "currency"          char(3) NOT NULL DEFAULT 'USD',
        "email_verified_at" timestamptz NULL,
        "created_at"        timestamptz NOT NULL DEFAULT now(),
        "updated_at"        timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT "PK_users" PRIMARY KEY ("id"),
        CONSTRAINT "UQ_users_email" UNIQUE ("email"),
        CONSTRAINT "CHK_users_email_lowercase" CHECK ("email" = lower("email")),
        CONSTRAINT "CHK_users_username_length" CHECK (char_length("username") BETWEEN 3 AND 20),
        CONSTRAINT "CHK_users_currency" CHECK ("currency" ~ '^[A-Z]{3}$')
      )
    `);

    await queryRunner.query(`
      CREATE TABLE "categories" (
        "id"         uuid NOT NULL DEFAULT gen_random_uuid(),
        "user_id"    uuid NOT NULL,
        "name"       varchar(40) NOT NULL,
        "created_at" timestamptz NOT NULL DEFAULT now(),
        "updated_at" timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT "PK_categories" PRIMARY KEY ("id"),
        -- Target of the composite foreign keys below: lets the database prove
        -- that a transaction or budget only ever points at its owner's category.
        CONSTRAINT "UQ_categories_id_user" UNIQUE ("id", "user_id"),
        CONSTRAINT "CHK_categories_name" CHECK (char_length(btrim("name")) BETWEEN 1 AND 40),
        CONSTRAINT "FK_categories_user" FOREIGN KEY ("user_id")
          REFERENCES "users"("id") ON DELETE CASCADE
      )
    `);
    // Case-insensitive uniqueness per user ("Food" and "food" are the same category).
    await queryRunner.query(
      `CREATE UNIQUE INDEX "UQ_categories_user_name" ON "categories" ("user_id", lower("name"))`,
    );

    await queryRunner.query(`CREATE TYPE "transaction_type" AS ENUM ('income', 'expense')`);

    await queryRunner.query(`
      CREATE TABLE "transactions" (
        "id"           uuid NOT NULL DEFAULT gen_random_uuid(),
        "user_id"      uuid NOT NULL,
        "client_id"    uuid NOT NULL,
        "category_id"  uuid NULL,
        "type"         "transaction_type" NOT NULL,
        "title"        varchar(100) NOT NULL,
        "amount_cents" integer NOT NULL,
        "occurred_on"  date NOT NULL,
        "note"         varchar(500) NULL,
        "created_at"   timestamptz NOT NULL DEFAULT now(),
        "updated_at"   timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT "PK_transactions" PRIMARY KEY ("id"),
        CONSTRAINT "UQ_transactions_user_client" UNIQUE ("user_id", "client_id"),
        CONSTRAINT "CHK_transactions_amount" CHECK ("amount_cents" > 0 AND "amount_cents" <= 1000000000),
        CONSTRAINT "CHK_transactions_title" CHECK (char_length(btrim("title")) BETWEEN 1 AND 100),
        CONSTRAINT "FK_transactions_user" FOREIGN KEY ("user_id")
          REFERENCES "users"("id") ON DELETE CASCADE,
        -- Deleting a category keeps its transactions, uncategorised.
        CONSTRAINT "FK_transactions_category" FOREIGN KEY ("category_id", "user_id")
          REFERENCES "categories"("id", "user_id") ON DELETE SET NULL ("category_id")
      )
    `);
    // List, filter, export and reports all read "this user's transactions in a
    // date range, newest first"; id makes the order total for stable paging.
    await queryRunner.query(
      `CREATE INDEX "IDX_transactions_user_date" ON "transactions" ("user_id", "occurred_on" DESC, "id" DESC)`,
    );
    // Per-category filters and budget spend; also serves the FK on category delete.
    await queryRunner.query(
      `CREATE INDEX "IDX_transactions_category_date" ON "transactions" ("category_id", "occurred_on") WHERE "category_id" IS NOT NULL`,
    );

    await queryRunner.query(`
      CREATE TABLE "budgets" (
        "id"           uuid NOT NULL DEFAULT gen_random_uuid(),
        "user_id"      uuid NOT NULL,
        "category_id"  uuid NOT NULL,
        "month"        date NOT NULL,
        "limit_cents"  integer NOT NULL,
        "created_at"   timestamptz NOT NULL DEFAULT now(),
        "updated_at"   timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT "PK_budgets" PRIMARY KEY ("id"),
        CONSTRAINT "UQ_budgets_category_month" UNIQUE ("user_id", "category_id", "month"),
        CONSTRAINT "CHK_budgets_month_first_day" CHECK (extract(day FROM "month") = 1),
        CONSTRAINT "CHK_budgets_limit" CHECK ("limit_cents" > 0 AND "limit_cents" <= 1000000000),
        CONSTRAINT "FK_budgets_user" FOREIGN KEY ("user_id")
          REFERENCES "users"("id") ON DELETE CASCADE,
        CONSTRAINT "FK_budgets_category" FOREIGN KEY ("category_id", "user_id")
          REFERENCES "categories"("id", "user_id") ON DELETE CASCADE
      )
    `);
    await queryRunner.query(
      `CREATE INDEX "IDX_budgets_user_month" ON "budgets" ("user_id", "month")`,
    );
    await queryRunner.query(`CREATE INDEX "IDX_budgets_category" ON "budgets" ("category_id")`);

    await queryRunner.query(`
      CREATE TYPE "auth_token_type" AS ENUM ('refresh', 'email_verification', 'password_reset')
    `);

    await queryRunner.query(`
      CREATE TABLE "auth_tokens" (
        "id"         uuid NOT NULL DEFAULT gen_random_uuid(),
        "user_id"    uuid NOT NULL,
        "type"       "auth_token_type" NOT NULL,
        "token_hash" char(64) NOT NULL,
        "expires_at" timestamptz NOT NULL,
        "used_at"    timestamptz NULL,
        "revoked_at" timestamptz NULL,
        "user_agent" varchar(255) NULL,
        "ip"         varchar(45) NULL,
        "created_at" timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT "PK_auth_tokens" PRIMARY KEY ("id"),
        CONSTRAINT "UQ_auth_tokens_hash" UNIQUE ("token_hash"),
        CONSTRAINT "FK_auth_tokens_user" FOREIGN KEY ("user_id")
          REFERENCES "users"("id") ON DELETE CASCADE
      )
    `);

    await queryRunner.query(
      `CREATE INDEX "IDX_auth_tokens_user_type" ON "auth_tokens" ("user_id", "type")`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_auth_tokens_expires" ON "auth_tokens" ("expires_at")`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE "auth_tokens"`);
    await queryRunner.query(`DROP TYPE "auth_token_type"`);
    await queryRunner.query(`DROP TABLE "budgets"`);
    await queryRunner.query(`DROP TABLE "transactions"`);
    await queryRunner.query(`DROP TYPE "transaction_type"`);
    await queryRunner.query(`DROP TABLE "categories"`);
    await queryRunner.query(`DROP TABLE "users"`);
  }
}
