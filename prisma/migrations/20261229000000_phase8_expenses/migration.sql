-- CreateTable
CREATE TABLE "expenses" (
    "id" UUID NOT NULL,
    "date" DATE NOT NULL,
    "category" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "amount" DECIMAL(14,2) NOT NULL,
    "currency" VARCHAR(3) NOT NULL,
    "rate_to_lkr" DECIMAL(14,6) NOT NULL,
    "amount_lkr" DECIMAL(14,2) NOT NULL,
    "course_id" UUID,
    "method" TEXT,
    "note" TEXT,
    "recorded_by" UUID NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,
    "archived_at" TIMESTAMPTZ(3),

    CONSTRAINT "expenses_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "expenses_date_idx" ON "expenses"("date");

-- CreateIndex
CREATE INDEX "expenses_course_id_idx" ON "expenses"("course_id");

-- AddForeignKey
ALTER TABLE "expenses" ADD CONSTRAINT "expenses_course_id_fkey" FOREIGN KEY ("course_id") REFERENCES "courses"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "expenses" ADD CONSTRAINT "expenses_recorded_by_fkey" FOREIGN KEY ("recorded_by") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;



-- Hand-written (Phase 8) ---------------------------------------------------

ALTER TABLE "expenses" ADD CONSTRAINT "expenses_amount_positive" CHECK ("amount" > 0 AND "amount_lkr" > 0 AND "rate_to_lkr" > 0);
ALTER TABLE "expenses" ADD CONSTRAINT "expenses_lkr_rate_one" CHECK ("currency" <> 'LKR' OR "rate_to_lkr" = 1);
ALTER TABLE "expenses" ADD CONSTRAINT "expenses_description_length" CHECK (char_length("description") BETWEEN 1 AND 300);
CREATE INDEX "expenses_live_date_idx" ON "expenses" ("date") WHERE "archived_at" IS NULL;

-- FR-8.1, NFR-5.2: an expense's rate and amounts are locked once saved.
CREATE FUNCTION "expenses_lock_rate"() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF (NEW."rate_to_lkr" IS DISTINCT FROM OLD."rate_to_lkr"
      OR NEW."amount_lkr" IS DISTINCT FROM OLD."amount_lkr"
      OR NEW."amount" IS DISTINCT FROM OLD."amount"
      OR NEW."currency" IS DISTINCT FROM OLD."currency")
     AND coalesce(current_setting('acl.rate_override', true), '') <> 'on' THEN
    RAISE EXCEPTION 'The rate and amounts of an expense are locked (NFR-5.2)';
  END IF;
  RETURN NEW;
END $$;

CREATE TRIGGER "expenses_lock_rate"
  BEFORE UPDATE ON "expenses"
  FOR EACH ROW EXECUTE FUNCTION "expenses_lock_rate"();

ALTER TABLE "expenses" ENABLE ROW LEVEL SECURITY;
