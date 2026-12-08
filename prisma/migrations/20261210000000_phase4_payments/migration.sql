-- AlterTable
ALTER TABLE "batches" ADD COLUMN     "final_due_date" DATE,
ADD COLUMN     "first_due_date" DATE,
ADD COLUMN     "second_due_date" DATE;

-- AlterTable
ALTER TABLE "instalments" ADD COLUMN     "due_soon_sent_at" TIMESTAMPTZ(3),
ADD COLUMN     "overdue_sent_at" TIMESTAMPTZ(3);

-- CreateTable
CREATE TABLE "refunds" (
    "id" UUID NOT NULL,
    "enrolment_id" UUID NOT NULL,
    "amount" DECIMAL(14,2) NOT NULL,
    "currency" VARCHAR(3) NOT NULL,
    "rate_to_lkr" DECIMAL(14,6) NOT NULL,
    "amount_lkr" DECIMAL(14,2) NOT NULL,
    "applied_amount" DECIMAL(14,2) NOT NULL,
    "refunded_on" DATE NOT NULL,
    "method" TEXT,
    "reason" TEXT NOT NULL,
    "recorded_by" UUID NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,
    "archived_at" TIMESTAMPTZ(3),

    CONSTRAINT "refunds_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "refunds_enrolment_id_idx" ON "refunds"("enrolment_id");

-- CreateIndex
CREATE INDEX "refunds_refunded_on_idx" ON "refunds"("refunded_on");

-- AddForeignKey
ALTER TABLE "refunds" ADD CONSTRAINT "refunds_enrolment_id_fkey" FOREIGN KEY ("enrolment_id") REFERENCES "enrolments"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "refunds" ADD CONSTRAINT "refunds_recorded_by_fkey" FOREIGN KEY ("recorded_by") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;


-- ---------------------------------------------------------------------------
-- Hand-written: rules Prisma cannot express.
-- ---------------------------------------------------------------------------

-- O-5: batch due dates run in order when set.
ALTER TABLE "batches"
  ADD CONSTRAINT "batches_due_dates_order" CHECK (
    ("first_due_date" IS NULL OR "second_due_date" IS NULL OR "first_due_date" <= "second_due_date")
    AND ("second_due_date" IS NULL OR "final_due_date" IS NULL OR "second_due_date" <= "final_due_date")
    AND ("first_due_date" IS NULL OR "final_due_date" IS NULL OR "first_due_date" <= "final_due_date")
  );

ALTER TABLE "refunds"
  ADD CONSTRAINT "refunds_amount" CHECK ("amount" > 0),
  ADD CONSTRAINT "refunds_rate" CHECK ("rate_to_lkr" > 0),
  ADD CONSTRAINT "refunds_amount_lkr" CHECK ("amount_lkr" >= 0),
  ADD CONSTRAINT "refunds_applied" CHECK ("applied_amount" >= 0),
  ADD CONSTRAINT "refunds_currency" CHECK ("currency" ~ '^[A-Z]{3}$'),
  ADD CONSTRAINT "refunds_lkr_rate_one" CHECK ("currency" <> 'LKR' OR "rate_to_lkr" = 1),
  ADD CONSTRAINT "refunds_reason_present" CHECK (length(btrim("reason")) > 0);

-- NFR-5.2: a confirmed payment also cannot be moved back out of "confirmed"
-- without the logged override.
CREATE OR REPLACE FUNCTION "payments_lock_rate"() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF OLD."status" = 'confirmed'
     AND (NEW."rate_to_lkr" IS DISTINCT FROM OLD."rate_to_lkr"
          OR NEW."amount_lkr" IS DISTINCT FROM OLD."amount_lkr"
          OR NEW."applied_amount" IS DISTINCT FROM OLD."applied_amount"
          OR NEW."amount" IS DISTINCT FROM OLD."amount"
          OR NEW."currency" IS DISTINCT FROM OLD."currency"
          OR NEW."status" IS DISTINCT FROM OLD."status")
     AND coalesce(current_setting('acl.rate_override', true), '') <> 'on' THEN
    RAISE EXCEPTION 'The rate and amounts of a confirmed payment are locked (NFR-5.2)';
  END IF;
  RETURN NEW;
END $$;

-- FR-4.5, NFR-5.2: a refund's rate and amounts are locked once saved.
CREATE FUNCTION "refunds_lock_rate"() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF (NEW."rate_to_lkr" IS DISTINCT FROM OLD."rate_to_lkr"
      OR NEW."amount_lkr" IS DISTINCT FROM OLD."amount_lkr"
      OR NEW."applied_amount" IS DISTINCT FROM OLD."applied_amount"
      OR NEW."amount" IS DISTINCT FROM OLD."amount"
      OR NEW."currency" IS DISTINCT FROM OLD."currency")
     AND coalesce(current_setting('acl.rate_override', true), '') <> 'on' THEN
    RAISE EXCEPTION 'The rate and amounts of a refund are locked (NFR-5.2)';
  END IF;
  RETURN NEW;
END $$;

CREATE TRIGGER "refunds_lock_rate"
  BEFORE UPDATE ON "refunds"
  FOR EACH ROW EXECUTE FUNCTION "refunds_lock_rate"();

-- Supabase Data API stays closed.
ALTER TABLE "refunds" ENABLE ROW LEVEL SECURITY;
