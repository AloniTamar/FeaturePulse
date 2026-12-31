ALTER TABLE "App" ADD COLUMN     "agentTokenHash" TEXT;
ALTER TABLE "Feature" ADD COLUMN     "removedAt" TIMESTAMP(3),
ADD COLUMN     "removalUrl" TEXT;
CREATE UNIQUE INDEX "App_agentTokenHash_key" ON "App"("agentTokenHash");
