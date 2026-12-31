-- Until now "uniqueUsers" counted everyone who saw or used a feature. From here on it counts
-- only people who used it, and "uniqueViewers" counts people who saw it. Rows written before
-- this migration keep the old meaning, because the raw events behind them are gone.
ALTER TABLE "DailyAggregate"  ADD COLUMN "uniqueViewers" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "WeeklyAggregate" ADD COLUMN "uniqueViewers" INTEGER NOT NULL DEFAULT 0;

-- False when the SDK had to identify a feature by its position in the layout
ALTER TABLE "Feature" ADD COLUMN "stableId" BOOLEAN NOT NULL DEFAULT true;
