// server/scripts/migrate-namespace-feature-ids.ts
//
// One-time data migration for the Feature-id collision fix (see ingestion.ts /
// namespacedFeatureId). Existing Feature.id values are raw client-side fingerprints
// (not scoped by appId), so two apps with the same screen/resource naming can share
// a row. This script rewrites every Feature.id to sha256(appId + ':' + old_id).
//
// DailyAggregate/WeeklyAggregate/StateTransition all reference Feature.id with
// ON UPDATE CASCADE, so updating Feature.id updates them automatically. RawEvent
// has no FK to Feature and must be updated separately.
//
// Run exactly once per database, with: npx ts-node scripts/migrate-namespace-feature-ids.ts
// Add --dry-run to preview without writing. A completion marker prevents accidental re-runs.

import fs from 'fs'
import path from 'path'
import crypto from 'crypto'
import { prisma } from '../src/db/client'
import { namespacedFeatureId } from '../src/utils/featureId'

// Running this twice against the same database would double-hash already-migrated
// ids (sha256(appId + ':' + newId) is never equal to newId, so there's no way to
// detect "already migrated" from the id alone). Guard with a marker file scoped to
// this database's connection string instead.
const dbUrlHash = crypto.createHash('sha256').update(process.env.DATABASE_URL ?? '').digest('hex').slice(0, 12)
const MARKER_PATH = path.join(__dirname, `.namespace-feature-ids.completed.${dbUrlHash}`)

async function main() {
  const dryRun = process.argv.includes('--dry-run')
  const force = process.argv.includes('--force')

  if (!dryRun && fs.existsSync(MARKER_PATH) && !force) {
    console.error(
      `This database already has a completion marker at ${MARKER_PATH}.\n` +
      `Re-running would double-hash already-migrated ids. Pass --force only if you are ` +
      `certain this database has not actually been migrated (e.g. the marker is stale).`
    )
    process.exitCode = 1
    return
  }

  const features = await prisma.feature.findMany({ select: { id: true, appId: true } })
  console.log(`Found ${features.length} feature(s) to check.`)

  const newIds = new Set<string>()
  const renames: { oldId: string; newId: string; appId: string }[] = []

  for (const f of features) {
    const newId = namespacedFeatureId(f.appId, f.id)
    if (newIds.has(newId)) {
      throw new Error(`Collision computing new id for feature ${f.id} (app ${f.appId}) — aborting, no changes applied beyond this point.`)
    }
    newIds.add(newId)
    renames.push({ oldId: f.id, newId, appId: f.appId })
  }

  console.log(`${renames.length} feature(s) will be remapped.`)

  if (dryRun) {
    console.log('Dry run — no changes applied.')
    return
  }

  await prisma.$transaction(async (tx) => {
    for (const { oldId, newId, appId } of renames) {
      await tx.$executeRawUnsafe(`UPDATE "Feature" SET id = $1 WHERE id = $2`, newId, oldId)
      await tx.$executeRawUnsafe(
        `UPDATE "RawEvent" SET "featureId" = $1 WHERE "featureId" = $2 AND "appId" = $3`,
        newId, oldId, appId
      )
    }
  })

  fs.writeFileSync(MARKER_PATH, `Migrated ${renames.length} feature(s) at ${new Date().toISOString()}\n`)
  console.log(`Done. Remapped ${renames.length} feature(s).`)
}

main()
  .catch((e) => {
    console.error(e)
    process.exitCode = 1
  })
  .finally(async () => {
    await prisma.$disconnect()
  })
