-- FR-14.3: default rates can come from ExchangeRate-API. A held rate waits for an admin.
-- Existing rates were all typed in by ACL and stay in use.
CREATE TYPE "RateSource" AS ENUM ('manual', 'automatic');
CREATE TYPE "RateStatus" AS ENUM ('active', 'held');

ALTER TABLE "exchange_rates"
  ADD COLUMN "source" "RateSource" NOT NULL DEFAULT 'manual',
  ADD COLUMN "status" "RateStatus" NOT NULL DEFAULT 'active';
