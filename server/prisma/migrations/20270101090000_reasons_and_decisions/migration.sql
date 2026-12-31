-- Verdicts now count people over a window instead of taps per week.

-- "Dead after N days" becomes the window. Dormant had no equivalent and is dropped.
ALTER TABLE "App" RENAME COLUMN "deadThresholdDays" TO "windowDays";
UPDATE "App" SET "windowDays" = LEAST(GREATEST("windowDays", 7), 180);
ALTER TABLE "App" DROP COLUMN "dormantThresholdDays",
ADD COLUMN     "minUsers" INTEGER NOT NULL DEFAULT 100,
ADD COLUMN     "reachPct" DOUBLE PRECISION NOT NULL DEFAULT 1,
ADD COLUMN     "usePct" DOUBLE PRECISION NOT NULL DEFAULT 1,
-- Existing apps start here: people were not recorded before, so old features wait a full window
ADD COLUMN     "deviceDataSince" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP;

ALTER TABLE "Feature" ADD COLUMN     "liveSince" TIMESTAMP(3),
ADD COLUMN     "lastRegistered" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
ADD COLUMN     "evidence" JSONB,
ADD COLUMN     "isEssential" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "decision" TEXT,
ADD COLUMN     "decisionNote" TEXT,
ADD COLUMN     "decidedAt" TIMESTAMP(3),
ADD COLUMN     "checkAgainAt" TIMESTAMP(3),
ALTER COLUMN "state" SET DEFAULT 'not_enough_data';
-- Times are stored as UTC, but the defaults above used the time zone of this session
UPDATE "App" SET "deviceDataSince" = NOW() AT TIME ZONE 'UTC';
UPDATE "Feature" SET "liveSince" = "firstSeen", "lastRegistered" = NOW() AT TIME ZONE 'UTC';

-- The old states judged by rate alone, so none of them can be translated into a reason.
-- Keep a record of the change; earlier rows in StateTransition are left as they were.
INSERT INTO "StateTransition" ("featureId", "oldState", "newState", "changedAt", "reason")
SELECT "id", "state", 'not_enough_data', NOW() AT TIME ZONE 'UTC', 'States were replaced by reasons' FROM "Feature";
UPDATE "Feature" SET "state" = 'not_enough_data';

CREATE TABLE "FeatureDevice" (
    "featureId" TEXT NOT NULL,
    "deviceId" TEXT NOT NULL,
    "lastSeen" TIMESTAMP(3) NOT NULL,
    "lastUsed" TIMESTAMP(3),

    CONSTRAINT "FeatureDevice_pkey" PRIMARY KEY ("featureId","deviceId")
);
CREATE TABLE "AppDevice" (
    "appId" TEXT NOT NULL,
    "deviceId" TEXT NOT NULL,
    "lastActive" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "AppDevice_pkey" PRIMARY KEY ("appId","deviceId")
);
ALTER TABLE "FeatureDevice" ADD CONSTRAINT "FeatureDevice_featureId_fkey" FOREIGN KEY ("featureId") REFERENCES "Feature"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "AppDevice" ADD CONSTRAINT "AppDevice_appId_fkey" FOREIGN KEY ("appId") REFERENCES "App"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Only the old states read it, and it can be rebuilt from DailyAggregate
DROP TABLE "WeeklyAggregate";
