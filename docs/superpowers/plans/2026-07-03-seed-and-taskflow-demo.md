# Seed + TaskFlow Demo App Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Extend the production DB seed with 4 new apps (120 features total) and replace the existing generic demo-app with a TaskFlow-branded Android app wired to production.

**Architecture:** Part 1 (Tasks 1–5) extends `server/prisma/seed.ts` in-place, one app per task, then runs against production. Part 2 (Tasks 6–9) replaces all demo-app source files with TaskFlow-branded activities; SDK initialises via a renamed Application class reading keys from `BuildConfig`.

**Tech Stack:** TypeScript, Prisma, ts-node (seed); Kotlin, Android ViewBinding, Material Components 1.11.0 (demo app)

## Global Constraints

- `fid(screen, resource)` must concatenate with `":"`: `screen + ':' + resource` — matches SDK's `Fingerprinter.generate()` which does `"$screenName:$resourceName"`
- All 6 app names must appear in the `deleteMany` list: `['ShopMate Pro', 'FitTrack', 'TaskFlow', 'NoteSync', 'InvoicePro', 'StaffScheduler']`
- TaskFlow screen names are Activity `javaClass.simpleName` values: `TaskListActivity`, `TaskDetailActivity`, `ProjectActivity`, `SettingsActivity`
- After Task 5, record the printed `TaskFlow apiKey` and `appId` — they go into `gradle.properties` as `FP_API_KEY` and `FP_APP_ID`
- Production server URL in `TaskFlowApplication`: `https://featurepulse.up.railway.app`
- Android: `minSdk=21`, `compileSdk=34`, `targetSdk=34`, ViewBinding enabled, no new dependencies
- Every interactive view in demo-app XML must have `android:id` exactly matching the Sync Contract (spec §4)
- Never commit the production `DATABASE_URL` — pass it inline or via shell env only

---

### Task 1: Fix fingerprint separator + add TaskFlow to seed.ts

**Files:**
- Modify: `server/prisma/seed.ts` (lines 9–11 and 199–201, then append before final `console.log`)

**Interfaces:**
- Produces: corrected `fid()`, expanded `deleteMany`, TaskFlow block at end of `main()`; console prints `TaskFlow apiKey: fp_...` and `TaskFlow appId: <uuid>`

- [ ] **Step 1: Fix `fid()` — open `server/prisma/seed.ts` and replace lines 9–11**

```typescript
function fid(screen: string, resource: string) {
  return crypto.createHash('sha256').update(screen + ':' + resource).digest('hex')
}
```

- [ ] **Step 2: Expand `deleteMany` — replace the existing deleteMany call (around line 199)**

```typescript
  await prisma.app.deleteMany({
    where: { userId: user.id, name: { in: ['ShopMate Pro', 'FitTrack', 'TaskFlow', 'NoteSync', 'InvoicePro', 'StaffScheduler'] } },
  })
```

- [ ] **Step 3: Add TaskFlow block — insert before `console.log('Seed complete.')` at the bottom of `main()`**

```typescript
  // ─── App 3: TaskFlow ──────────────────────────────────────────────────────
  const taskFlowKey = freshApiKey()
  const taskFlow = await prisma.app.create({
    data: {
      name: 'TaskFlow',
      packageName: 'com.featurepulse.demo',
      apiKey: taskFlowKey,
      apiKeyHash: taskFlowKey,
      userId: user.id,
      createdAt: daysAgo(61),
    },
  })

  const taskFlowFeatures: Array<{
    screen: string; resource: string; state: string
    lastInteraction: Date | null; firstSeen: Date
  }> = [
    { screen: 'TaskListActivity',   resource: 'btn_create_task',      state: 'THRIVING',  lastInteraction: daysAgo(0),  firstSeen: daysAgo(59) },
    { screen: 'TaskListActivity',   resource: 'btn_search',           state: 'THRIVING',  lastInteraction: daysAgo(0),  firstSeen: daysAgo(59) },
    { screen: 'TaskListActivity',   resource: 'btn_filter',           state: 'DECLINING', lastInteraction: daysAgo(2),  firstSeen: daysAgo(57) },
    { screen: 'TaskListActivity',   resource: 'btn_sort',             state: 'DORMANT',   lastInteraction: daysAgo(18), firstSeen: daysAgo(54) },
    { screen: 'TaskDetailActivity', resource: 'btn_complete',         state: 'THRIVING',  lastInteraction: daysAgo(0),  firstSeen: daysAgo(58) },
    { screen: 'TaskDetailActivity', resource: 'btn_set_priority',     state: 'DECLINING', lastInteraction: daysAgo(3),  firstSeen: daysAgo(57) },
    { screen: 'TaskDetailActivity', resource: 'btn_set_reminder',     state: 'DORMANT',   lastInteraction: daysAgo(20), firstSeen: daysAgo(54) },
    { screen: 'TaskDetailActivity', resource: 'btn_share_task',       state: 'DEAD',      lastInteraction: null,        firstSeen: daysAgo(55) },
    { screen: 'TaskDetailActivity', resource: 'btn_attach_file',      state: 'DEAD',      lastInteraction: null,        firstSeen: daysAgo(55) },
    { screen: 'ProjectActivity',    resource: 'btn_new_project',      state: 'THRIVING',  lastInteraction: daysAgo(0),  firstSeen: daysAgo(56) },
    { screen: 'ProjectActivity',    resource: 'btn_share_project',    state: 'DEAD',      lastInteraction: null,        firstSeen: daysAgo(54) },
    { screen: 'ProjectActivity',    resource: 'btn_export_tasks',     state: 'DORMANT',   lastInteraction: daysAgo(22), firstSeen: daysAgo(53) },
    { screen: 'SettingsActivity',   resource: 'toggle_notifications', state: 'THRIVING',  lastInteraction: daysAgo(1),  firstSeen: daysAgo(55) },
    { screen: 'SettingsActivity',   resource: 'toggle_dark_mode',     state: 'DECLINING', lastInteraction: daysAgo(4),  firstSeen: daysAgo(54) },
    { screen: 'SettingsActivity',   resource: 'btn_sync_calendar',    state: 'DEAD',      lastInteraction: null,        firstSeen: daysAgo(52) },
  ]

  const taskFlowAllRows: AggRow[] = []

  for (const f of taskFlowFeatures) {
    const id = fid(f.screen, f.resource)
    await prisma.feature.create({
      data: {
        id,
        appId: taskFlow.id,
        elementType: 'View',
        resourceName: f.resource,
        screenName: f.screen,
        state: f.state,
        firstSeen: f.firstSeen,
        lastInteraction: f.lastInteraction,
      },
    })

    const aggFn = f.state === 'THRIVING' ? thrivingAggregates
      : f.state === 'DECLINING' ? decliningAggregates
      : f.state === 'DORMANT'   ? dormantAggregates
      : deadAggregates

    const rows = aggFn(id, taskFlow.id)
    await prisma.dailyAggregate.createMany({ data: rows })
    taskFlowAllRows.push(...rows)
    await seedWeeklyAggregates(id, rows)

    if (f.state === 'THRIVING') {
      await prisma.stateTransition.create({ data: { featureId: id, oldState: null, newState: 'THRIVING', changedAt: f.firstSeen, reason: 'Feature first seen' } })
    } else if (f.state === 'DECLINING') {
      await prisma.stateTransition.createMany({ data: [
        { featureId: id, oldState: null,       newState: 'THRIVING',  changedAt: f.firstSeen, reason: 'Feature first seen' },
        { featureId: id, oldState: 'THRIVING', newState: 'DECLINING', changedAt: daysAgo(22), reason: 'Interaction rate fell below 2% for 7 days' },
      ]})
    } else if (f.state === 'DORMANT') {
      await prisma.stateTransition.createMany({ data: [
        { featureId: id, oldState: null,        newState: 'THRIVING',  changedAt: f.firstSeen, reason: 'Feature first seen' },
        { featureId: id, oldState: 'THRIVING',  newState: 'DECLINING', changedAt: daysAgo(32), reason: 'Interaction rate fell below 2% for 7 days' },
        { featureId: id, oldState: 'DECLINING', newState: 'DORMANT',   changedAt: daysAgo(16), reason: 'Interaction rate below 1% for 14 days' },
      ]})
    } else {
      await prisma.stateTransition.createMany({ data: [
        { featureId: id, oldState: null,        newState: 'THRIVING',  changedAt: f.firstSeen, reason: 'Feature first seen' },
        { featureId: id, oldState: 'THRIVING',  newState: 'DECLINING', changedAt: daysAgo(45), reason: 'Interaction rate fell below 2% for 7 days' },
        { featureId: id, oldState: 'DECLINING', newState: 'DORMANT',   changedAt: daysAgo(33), reason: 'Interaction rate below 1% for 14 days' },
        { featureId: id, oldState: 'DORMANT',   newState: 'DEAD',      changedAt: daysAgo(5),  reason: 'Zero interactions for 30 days' },
      ]})
    }
  }

  await seedAppDailyStats(taskFlow.id, taskFlowAllRows)
  console.log(`✓ TaskFlow — ${taskFlowFeatures.length} features`)
  console.log(`  TaskFlow apiKey: ${taskFlowKey}`)
  console.log(`  TaskFlow appId:  ${taskFlow.id}`)
```

- [ ] **Step 4: Verify TypeScript compiles**

```bash
cd server && npx tsc --noEmit
```
Expected: no output (zero errors).

- [ ] **Step 5: Commit**

```bash
git add server/prisma/seed.ts
git commit -m "feat(seed): fix fid() colon separator + add TaskFlow (15 features)"
```

---

### Task 2: Add NoteSync to seed.ts

**Files:**
- Modify: `server/prisma/seed.ts`

**Interfaces:**
- Consumes: `fid()`, `freshApiKey()`, `daysAgo()`, `thrivingAggregates()`, `decliningAggregates()`, `dormantAggregates()`, `deadAggregates()`, `seedWeeklyAggregates()`, `seedAppDailyStats()`, `prisma`, `user.id`, `AggRow` type — all defined earlier in the file
- Produces: NoteSync block appended after the TaskFlow block, before `console.log('Seed complete.')`

- [ ] **Step 1: Insert NoteSync block after the TaskFlow block, before `console.log('Seed complete.')`**

```typescript
  // ─── App 4: NoteSync ──────────────────────────────────────────────────────
  const noteSyncKey = freshApiKey()
  const noteSync = await prisma.app.create({
    data: {
      name: 'NoteSync',
      packageName: 'com.notesync.app',
      apiKey: noteSyncKey,
      apiKeyHash: noteSyncKey,
      userId: user.id,
      createdAt: daysAgo(62),
    },
  })

  const noteSyncFeatures: Array<{
    screen: string; resource: string; state: string
    lastInteraction: Date | null; firstSeen: Date
  }> = [
    { screen: 'NoteListScreen', resource: 'btn_create_note',       state: 'THRIVING',  lastInteraction: daysAgo(0),  firstSeen: daysAgo(59) },
    { screen: 'NoteListScreen', resource: 'btn_search',            state: 'THRIVING',  lastInteraction: daysAgo(0),  firstSeen: daysAgo(59) },
    { screen: 'NoteListScreen', resource: 'fab_new_note',          state: 'THRIVING',  lastInteraction: daysAgo(0),  firstSeen: daysAgo(59) },
    { screen: 'NoteListScreen', resource: 'toggle_grid_view',      state: 'DECLINING', lastInteraction: daysAgo(2),  firstSeen: daysAgo(57) },
    { screen: 'NoteListScreen', resource: 'btn_sort_notes',        state: 'DORMANT',   lastInteraction: daysAgo(19), firstSeen: daysAgo(54) },
    { screen: 'NoteListScreen', resource: 'btn_select_all',        state: 'DEAD',      lastInteraction: null,        firstSeen: daysAgo(55) },
    { screen: 'NoteListScreen', resource: 'btn_import',            state: 'DEAD',      lastInteraction: null,        firstSeen: daysAgo(55) },
    { screen: 'EditorScreen',   resource: 'btn_save',              state: 'THRIVING',  lastInteraction: daysAgo(0),  firstSeen: daysAgo(58) },
    { screen: 'EditorScreen',   resource: 'btn_bold',              state: 'THRIVING',  lastInteraction: daysAgo(0),  firstSeen: daysAgo(58) },
    { screen: 'EditorScreen',   resource: 'btn_insert_checklist',  state: 'THRIVING',  lastInteraction: daysAgo(1),  firstSeen: daysAgo(57) },
    { screen: 'EditorScreen',   resource: 'btn_italic',            state: 'DECLINING', lastInteraction: daysAgo(3),  firstSeen: daysAgo(56) },
    { screen: 'EditorScreen',   resource: 'btn_underline',         state: 'DECLINING', lastInteraction: daysAgo(4),  firstSeen: daysAgo(56) },
    { screen: 'EditorScreen',   resource: 'btn_insert_image',      state: 'DORMANT',   lastInteraction: daysAgo(17), firstSeen: daysAgo(54) },
    { screen: 'EditorScreen',   resource: 'btn_word_count',        state: 'DORMANT',   lastInteraction: daysAgo(21), firstSeen: daysAgo(53) },
    { screen: 'EditorScreen',   resource: 'btn_share_note',        state: 'DEAD',      lastInteraction: null,        firstSeen: daysAgo(55) },
    { screen: 'EditorScreen',   resource: 'btn_export_pdf',        state: 'DEAD',      lastInteraction: null,        firstSeen: daysAgo(55) },
    { screen: 'EditorScreen',   resource: 'btn_voice_input',       state: 'DEAD',      lastInteraction: null,        firstSeen: daysAgo(54) },
    { screen: 'EditorScreen',   resource: 'btn_insert_table',      state: 'DEAD',      lastInteraction: null,        firstSeen: daysAgo(54) },
    { screen: 'TagsScreen',     resource: 'btn_create_tag',        state: 'THRIVING',  lastInteraction: daysAgo(1),  firstSeen: daysAgo(56) },
    { screen: 'TagsScreen',     resource: 'btn_rename_tag',        state: 'DECLINING', lastInteraction: daysAgo(5),  firstSeen: daysAgo(54) },
    { screen: 'TagsScreen',     resource: 'btn_delete_tag',        state: 'DECLINING', lastInteraction: daysAgo(6),  firstSeen: daysAgo(54) },
    { screen: 'TagsScreen',     resource: 'btn_tag_color',         state: 'DORMANT',   lastInteraction: daysAgo(23), firstSeen: daysAgo(52) },
    { screen: 'TagsScreen',     resource: 'btn_merge_tags',        state: 'DEAD',      lastInteraction: null,        firstSeen: daysAgo(53) },
    { screen: 'SearchScreen',   resource: 'field_search',          state: 'THRIVING',  lastInteraction: daysAgo(0),  firstSeen: daysAgo(58) },
    { screen: 'SearchScreen',   resource: 'btn_filter_by_tag',     state: 'DECLINING', lastInteraction: daysAgo(4),  firstSeen: daysAgo(55) },
    { screen: 'SearchScreen',   resource: 'btn_filter_by_date',    state: 'DORMANT',   lastInteraction: daysAgo(25), firstSeen: daysAgo(53) },
    { screen: 'SearchScreen',   resource: 'btn_save_search',       state: 'DEAD',      lastInteraction: null,        firstSeen: daysAgo(52) },
    { screen: 'SearchScreen',   resource: 'toggle_search_content', state: 'DEAD',      lastInteraction: null,        firstSeen: daysAgo(52) },
    { screen: 'SettingsScreen', resource: 'toggle_auto_sync',      state: 'THRIVING',  lastInteraction: daysAgo(0),  firstSeen: daysAgo(57) },
    { screen: 'SettingsScreen', resource: 'toggle_dark_mode',      state: 'DECLINING', lastInteraction: daysAgo(3),  firstSeen: daysAgo(55) },
    { screen: 'SettingsScreen', resource: 'toggle_biometric_lock', state: 'DORMANT',   lastInteraction: daysAgo(24), firstSeen: daysAgo(53) },
    { screen: 'SettingsScreen', resource: 'btn_export_all',        state: 'DEAD',      lastInteraction: null,        firstSeen: daysAgo(54) },
    { screen: 'SettingsScreen', resource: 'btn_clear_cache',       state: 'DEAD',      lastInteraction: null,        firstSeen: daysAgo(54) },
    { screen: 'SettingsScreen', resource: 'btn_backup_now',        state: 'DEAD',      lastInteraction: null,        firstSeen: daysAgo(53) },
  ]

  const noteSyncAllRows: AggRow[] = []

  for (const f of noteSyncFeatures) {
    const id = fid(f.screen, f.resource)
    await prisma.feature.create({
      data: {
        id,
        appId: noteSync.id,
        elementType: 'View',
        resourceName: f.resource,
        screenName: f.screen,
        state: f.state,
        firstSeen: f.firstSeen,
        lastInteraction: f.lastInteraction,
      },
    })

    const aggFn = f.state === 'THRIVING' ? thrivingAggregates
      : f.state === 'DECLINING' ? decliningAggregates
      : f.state === 'DORMANT'   ? dormantAggregates
      : deadAggregates

    const rows = aggFn(id, noteSync.id)
    await prisma.dailyAggregate.createMany({ data: rows })
    noteSyncAllRows.push(...rows)
    await seedWeeklyAggregates(id, rows)

    if (f.state === 'THRIVING') {
      await prisma.stateTransition.create({ data: { featureId: id, oldState: null, newState: 'THRIVING', changedAt: f.firstSeen, reason: 'Feature first seen' } })
    } else if (f.state === 'DECLINING') {
      await prisma.stateTransition.createMany({ data: [
        { featureId: id, oldState: null,       newState: 'THRIVING',  changedAt: f.firstSeen, reason: 'Feature first seen' },
        { featureId: id, oldState: 'THRIVING', newState: 'DECLINING', changedAt: daysAgo(22), reason: 'Interaction rate fell below 2% for 7 days' },
      ]})
    } else if (f.state === 'DORMANT') {
      await prisma.stateTransition.createMany({ data: [
        { featureId: id, oldState: null,        newState: 'THRIVING',  changedAt: f.firstSeen, reason: 'Feature first seen' },
        { featureId: id, oldState: 'THRIVING',  newState: 'DECLINING', changedAt: daysAgo(32), reason: 'Interaction rate fell below 2% for 7 days' },
        { featureId: id, oldState: 'DECLINING', newState: 'DORMANT',   changedAt: daysAgo(16), reason: 'Interaction rate below 1% for 14 days' },
      ]})
    } else {
      await prisma.stateTransition.createMany({ data: [
        { featureId: id, oldState: null,        newState: 'THRIVING',  changedAt: f.firstSeen, reason: 'Feature first seen' },
        { featureId: id, oldState: 'THRIVING',  newState: 'DECLINING', changedAt: daysAgo(45), reason: 'Interaction rate fell below 2% for 7 days' },
        { featureId: id, oldState: 'DECLINING', newState: 'DORMANT',   changedAt: daysAgo(33), reason: 'Interaction rate below 1% for 14 days' },
        { featureId: id, oldState: 'DORMANT',   newState: 'DEAD',      changedAt: daysAgo(5),  reason: 'Zero interactions for 30 days' },
      ]})
    }
  }

  await seedAppDailyStats(noteSync.id, noteSyncAllRows)
  console.log(`✓ NoteSync — ${noteSyncFeatures.length} features`)
```

- [ ] **Step 2: Verify TypeScript compiles**

```bash
cd server && npx tsc --noEmit
```
Expected: no output.

- [ ] **Step 3: Commit**

```bash
git add server/prisma/seed.ts
git commit -m "feat(seed): add NoteSync (34 features)"
```

---

### Task 3: Add InvoicePro to seed.ts

**Files:**
- Modify: `server/prisma/seed.ts`

**Interfaces:**
- Consumes: same helpers as Task 2
- Produces: InvoicePro block appended after NoteSync block, before `console.log('Seed complete.')`

- [ ] **Step 1: Insert InvoicePro block after the NoteSync block, before `console.log('Seed complete.')`**

```typescript
  // ─── App 5: InvoicePro ────────────────────────────────────────────────────
  const invoiceProKey = freshApiKey()
  const invoicePro = await prisma.app.create({
    data: {
      name: 'InvoicePro',
      packageName: 'com.invoicepro.app',
      apiKey: invoiceProKey,
      apiKeyHash: invoiceProKey,
      userId: user.id,
      createdAt: daysAgo(60),
    },
  })

  const invoiceProFeatures: Array<{
    screen: string; resource: string; state: string
    lastInteraction: Date | null; firstSeen: Date
  }> = [
    { screen: 'DashboardScreen',      resource: 'card_revenue_summary',  state: 'THRIVING',  lastInteraction: daysAgo(0),  firstSeen: daysAgo(59) },
    { screen: 'DashboardScreen',      resource: 'btn_create_invoice',    state: 'THRIVING',  lastInteraction: daysAgo(0),  firstSeen: daysAgo(59) },
    { screen: 'DashboardScreen',      resource: 'chart_monthly_revenue', state: 'THRIVING',  lastInteraction: daysAgo(0),  firstSeen: daysAgo(58) },
    { screen: 'DashboardScreen',      resource: 'btn_view_overdue',      state: 'DECLINING', lastInteraction: daysAgo(2),  firstSeen: daysAgo(57) },
    { screen: 'DashboardScreen',      resource: 'card_pending_count',    state: 'DECLINING', lastInteraction: daysAgo(3),  firstSeen: daysAgo(57) },
    { screen: 'DashboardScreen',      resource: 'btn_refresh_dashboard', state: 'DORMANT',   lastInteraction: daysAgo(18), firstSeen: daysAgo(54) },
    { screen: 'DashboardScreen',      resource: 'widget_tax_summary',    state: 'DEAD',      lastInteraction: null,        firstSeen: daysAgo(55) },
    { screen: 'CreateInvoiceScreen',  resource: 'btn_add_line_item',     state: 'THRIVING',  lastInteraction: daysAgo(0),  firstSeen: daysAgo(58) },
    { screen: 'CreateInvoiceScreen',  resource: 'field_client_select',   state: 'THRIVING',  lastInteraction: daysAgo(0),  firstSeen: daysAgo(58) },
    { screen: 'CreateInvoiceScreen',  resource: 'btn_save_draft',        state: 'THRIVING',  lastInteraction: daysAgo(1),  firstSeen: daysAgo(57) },
    { screen: 'CreateInvoiceScreen',  resource: 'btn_send_invoice',      state: 'THRIVING',  lastInteraction: daysAgo(0),  firstSeen: daysAgo(57) },
    { screen: 'CreateInvoiceScreen',  resource: 'btn_add_discount',      state: 'DECLINING', lastInteraction: daysAgo(4),  firstSeen: daysAgo(55) },
    { screen: 'CreateInvoiceScreen',  resource: 'btn_add_tax',           state: 'DECLINING', lastInteraction: daysAgo(5),  firstSeen: daysAgo(55) },
    { screen: 'CreateInvoiceScreen',  resource: 'btn_preview_pdf',       state: 'DECLINING', lastInteraction: daysAgo(6),  firstSeen: daysAgo(55) },
    { screen: 'CreateInvoiceScreen',  resource: 'btn_add_logo',          state: 'DORMANT',   lastInteraction: daysAgo(20), firstSeen: daysAgo(53) },
    { screen: 'CreateInvoiceScreen',  resource: 'btn_add_notes',         state: 'DORMANT',   lastInteraction: daysAgo(22), firstSeen: daysAgo(53) },
    { screen: 'CreateInvoiceScreen',  resource: 'btn_payment_terms',     state: 'DORMANT',   lastInteraction: daysAgo(24), firstSeen: daysAgo(52) },
    { screen: 'CreateInvoiceScreen',  resource: 'btn_recurring_setup',   state: 'DEAD',      lastInteraction: null,        firstSeen: daysAgo(54) },
    { screen: 'CreateInvoiceScreen',  resource: 'btn_multi_currency',    state: 'DEAD',      lastInteraction: null,        firstSeen: daysAgo(54) },
    { screen: 'ClientsScreen',        resource: 'btn_add_client',        state: 'THRIVING',  lastInteraction: daysAgo(0),  firstSeen: daysAgo(58) },
    { screen: 'ClientsScreen',        resource: 'btn_search_clients',    state: 'THRIVING',  lastInteraction: daysAgo(0),  firstSeen: daysAgo(58) },
    { screen: 'ClientsScreen',        resource: 'btn_client_history',    state: 'DECLINING', lastInteraction: daysAgo(5),  firstSeen: daysAgo(55) },
    { screen: 'ClientsScreen',        resource: 'btn_import_contacts',   state: 'DEAD',      lastInteraction: null,        firstSeen: daysAgo(54) },
    { screen: 'ClientsScreen',        resource: 'btn_export_clients',    state: 'DEAD',      lastInteraction: null,        firstSeen: daysAgo(54) },
    { screen: 'ClientsScreen',        resource: 'btn_merge_clients',     state: 'DEAD',      lastInteraction: null,        firstSeen: daysAgo(53) },
    { screen: 'ClientsScreen',        resource: 'btn_client_portal',     state: 'DEAD',      lastInteraction: null,        firstSeen: daysAgo(53) },
    { screen: 'ReportsScreen',        resource: 'btn_revenue_report',    state: 'DECLINING', lastInteraction: daysAgo(7),  firstSeen: daysAgo(54) },
    { screen: 'ReportsScreen',        resource: 'btn_tax_report',        state: 'DORMANT',   lastInteraction: daysAgo(25), firstSeen: daysAgo(52) },
    { screen: 'ReportsScreen',        resource: 'btn_custom_date_range', state: 'DORMANT',   lastInteraction: daysAgo(26), firstSeen: daysAgo(52) },
    { screen: 'ReportsScreen',        resource: 'btn_export_report',     state: 'DEAD',      lastInteraction: null,        firstSeen: daysAgo(53) },
    { screen: 'ReportsScreen',        resource: 'btn_schedule_report',   state: 'DEAD',      lastInteraction: null,        firstSeen: daysAgo(52) },
    { screen: 'ReportsScreen',        resource: 'chart_client_breakdown',state: 'DEAD',      lastInteraction: null,        firstSeen: daysAgo(52) },
    { screen: 'SettingsScreen',       resource: 'btn_invoice_template',  state: 'DECLINING', lastInteraction: daysAgo(8),  firstSeen: daysAgo(54) },
    { screen: 'SettingsScreen',       resource: 'toggle_auto_reminder',  state: 'DORMANT',   lastInteraction: daysAgo(27), firstSeen: daysAgo(51) },
    { screen: 'SettingsScreen',       resource: 'btn_payment_gateway',   state: 'DEAD',      lastInteraction: null,        firstSeen: daysAgo(52) },
    { screen: 'SettingsScreen',       resource: 'btn_signature_setup',   state: 'DEAD',      lastInteraction: null,        firstSeen: daysAgo(51) },
  ]

  const invoiceProAllRows: AggRow[] = []

  for (const f of invoiceProFeatures) {
    const id = fid(f.screen, f.resource)
    await prisma.feature.create({
      data: {
        id,
        appId: invoicePro.id,
        elementType: 'View',
        resourceName: f.resource,
        screenName: f.screen,
        state: f.state,
        firstSeen: f.firstSeen,
        lastInteraction: f.lastInteraction,
      },
    })

    const aggFn = f.state === 'THRIVING' ? thrivingAggregates
      : f.state === 'DECLINING' ? decliningAggregates
      : f.state === 'DORMANT'   ? dormantAggregates
      : deadAggregates

    const rows = aggFn(id, invoicePro.id)
    await prisma.dailyAggregate.createMany({ data: rows })
    invoiceProAllRows.push(...rows)
    await seedWeeklyAggregates(id, rows)

    if (f.state === 'THRIVING') {
      await prisma.stateTransition.create({ data: { featureId: id, oldState: null, newState: 'THRIVING', changedAt: f.firstSeen, reason: 'Feature first seen' } })
    } else if (f.state === 'DECLINING') {
      await prisma.stateTransition.createMany({ data: [
        { featureId: id, oldState: null,       newState: 'THRIVING',  changedAt: f.firstSeen, reason: 'Feature first seen' },
        { featureId: id, oldState: 'THRIVING', newState: 'DECLINING', changedAt: daysAgo(22), reason: 'Interaction rate fell below 2% for 7 days' },
      ]})
    } else if (f.state === 'DORMANT') {
      await prisma.stateTransition.createMany({ data: [
        { featureId: id, oldState: null,        newState: 'THRIVING',  changedAt: f.firstSeen, reason: 'Feature first seen' },
        { featureId: id, oldState: 'THRIVING',  newState: 'DECLINING', changedAt: daysAgo(32), reason: 'Interaction rate fell below 2% for 7 days' },
        { featureId: id, oldState: 'DECLINING', newState: 'DORMANT',   changedAt: daysAgo(16), reason: 'Interaction rate below 1% for 14 days' },
      ]})
    } else {
      await prisma.stateTransition.createMany({ data: [
        { featureId: id, oldState: null,        newState: 'THRIVING',  changedAt: f.firstSeen, reason: 'Feature first seen' },
        { featureId: id, oldState: 'THRIVING',  newState: 'DECLINING', changedAt: daysAgo(45), reason: 'Interaction rate fell below 2% for 7 days' },
        { featureId: id, oldState: 'DECLINING', newState: 'DORMANT',   changedAt: daysAgo(33), reason: 'Interaction rate below 1% for 14 days' },
        { featureId: id, oldState: 'DORMANT',   newState: 'DEAD',      changedAt: daysAgo(5),  reason: 'Zero interactions for 30 days' },
      ]})
    }
  }

  await seedAppDailyStats(invoicePro.id, invoiceProAllRows)
  console.log(`✓ InvoicePro — ${invoiceProFeatures.length} features`)
```

- [ ] **Step 2: Verify TypeScript compiles**

```bash
cd server && npx tsc --noEmit
```
Expected: no output.

- [ ] **Step 3: Commit**

```bash
git add server/prisma/seed.ts
git commit -m "feat(seed): add InvoicePro (36 features)"
```

---

### Task 4: Add StaffScheduler to seed.ts

**Files:**
- Modify: `server/prisma/seed.ts`

**Interfaces:**
- Consumes: same helpers as Task 2
- Produces: StaffScheduler block appended after InvoicePro block, before `console.log('Seed complete.')`

- [ ] **Step 1: Insert StaffScheduler block after the InvoicePro block, before `console.log('Seed complete.')`**

```typescript
  // ─── App 6: StaffScheduler ────────────────────────────────────────────────
  const staffKey = freshApiKey()
  const staffScheduler = await prisma.app.create({
    data: {
      name: 'StaffScheduler',
      packageName: 'com.staffscheduler.app',
      apiKey: staffKey,
      apiKeyHash: staffKey,
      userId: user.id,
      createdAt: daysAgo(58),
    },
  })

  const staffFeatures: Array<{
    screen: string; resource: string; state: string
    lastInteraction: Date | null; firstSeen: Date
  }> = [
    { screen: 'ScheduleScreen',   resource: 'btn_add_shift',          state: 'THRIVING',  lastInteraction: daysAgo(0),  firstSeen: daysAgo(57) },
    { screen: 'ScheduleScreen',   resource: 'view_weekly_calendar',   state: 'THRIVING',  lastInteraction: daysAgo(0),  firstSeen: daysAgo(57) },
    { screen: 'ScheduleScreen',   resource: 'btn_today',              state: 'THRIVING',  lastInteraction: daysAgo(0),  firstSeen: daysAgo(57) },
    { screen: 'ScheduleScreen',   resource: 'btn_publish_schedule',   state: 'THRIVING',  lastInteraction: daysAgo(1),  firstSeen: daysAgo(56) },
    { screen: 'ScheduleScreen',   resource: 'btn_copy_week',          state: 'DECLINING', lastInteraction: daysAgo(3),  firstSeen: daysAgo(55) },
    { screen: 'ScheduleScreen',   resource: 'toggle_month_view',      state: 'DORMANT',   lastInteraction: daysAgo(19), firstSeen: daysAgo(53) },
    { screen: 'ScheduleScreen',   resource: 'btn_export_schedule',    state: 'DEAD',      lastInteraction: null,        firstSeen: daysAgo(54) },
    { screen: 'ShiftScreen',      resource: 'btn_assign_staff',       state: 'THRIVING',  lastInteraction: daysAgo(0),  firstSeen: daysAgo(56) },
    { screen: 'ShiftScreen',      resource: 'btn_save_shift',         state: 'THRIVING',  lastInteraction: daysAgo(0),  firstSeen: daysAgo(56) },
    { screen: 'ShiftScreen',      resource: 'field_shift_time',       state: 'THRIVING',  lastInteraction: daysAgo(0),  firstSeen: daysAgo(56) },
    { screen: 'ShiftScreen',      resource: 'btn_repeat_shift',       state: 'DECLINING', lastInteraction: daysAgo(4),  firstSeen: daysAgo(54) },
    { screen: 'ShiftScreen',      resource: 'btn_add_break',          state: 'DECLINING', lastInteraction: daysAgo(5),  firstSeen: daysAgo(54) },
    { screen: 'ShiftScreen',      resource: 'btn_notify_staff',       state: 'DECLINING', lastInteraction: daysAgo(6),  firstSeen: daysAgo(53) },
    { screen: 'ShiftScreen',      resource: 'btn_shift_notes',        state: 'DORMANT',   lastInteraction: daysAgo(20), firstSeen: daysAgo(52) },
    { screen: 'ShiftScreen',      resource: 'toggle_overtime',        state: 'DORMANT',   lastInteraction: daysAgo(22), firstSeen: daysAgo(52) },
    { screen: 'ShiftScreen',      resource: 'btn_shift_template',     state: 'DORMANT',   lastInteraction: daysAgo(24), firstSeen: daysAgo(51) },
    { screen: 'ShiftScreen',      resource: 'btn_shift_cost',         state: 'DEAD',      lastInteraction: null,        firstSeen: daysAgo(53) },
    { screen: 'ApprovalsScreen',  resource: 'btn_approve_request',    state: 'THRIVING',  lastInteraction: daysAgo(0),  firstSeen: daysAgo(55) },
    { screen: 'ApprovalsScreen',  resource: 'btn_deny_request',       state: 'THRIVING',  lastInteraction: daysAgo(1),  firstSeen: daysAgo(55) },
    { screen: 'ApprovalsScreen',  resource: 'btn_bulk_approve',       state: 'DECLINING', lastInteraction: daysAgo(7),  firstSeen: daysAgo(53) },
    { screen: 'ApprovalsScreen',  resource: 'btn_request_history',    state: 'DECLINING', lastInteraction: daysAgo(8),  firstSeen: daysAgo(53) },
    { screen: 'ApprovalsScreen',  resource: 'toggle_approval_required',state: 'DORMANT',  lastInteraction: daysAgo(25), firstSeen: daysAgo(51) },
    { screen: 'ApprovalsScreen',  resource: 'btn_auto_approve',       state: 'DEAD',      lastInteraction: null,        firstSeen: daysAgo(52) },
    { screen: 'ApprovalsScreen',  resource: 'btn_escalate_request',   state: 'DEAD',      lastInteraction: null,        firstSeen: daysAgo(52) },
    { screen: 'StaffScreen',      resource: 'btn_add_staff',          state: 'THRIVING',  lastInteraction: daysAgo(0),  firstSeen: daysAgo(55) },
    { screen: 'StaffScreen',      resource: 'btn_set_availability',   state: 'DORMANT',   lastInteraction: daysAgo(26), firstSeen: daysAgo(51) },
    { screen: 'StaffScreen',      resource: 'btn_staff_report',       state: 'DEAD',      lastInteraction: null,        firstSeen: daysAgo(52) },
    { screen: 'StaffScreen',      resource: 'btn_import_staff',       state: 'DEAD',      lastInteraction: null,        firstSeen: daysAgo(52) },
    { screen: 'StaffScreen',      resource: 'btn_staff_groups',       state: 'DEAD',      lastInteraction: null,        firstSeen: daysAgo(51) },
    { screen: 'SettingsScreen',   resource: 'toggle_notifications',   state: 'THRIVING',  lastInteraction: daysAgo(1),  firstSeen: daysAgo(54) },
    { screen: 'SettingsScreen',   resource: 'btn_pay_rates',          state: 'DECLINING', lastInteraction: daysAgo(9),  firstSeen: daysAgo(52) },
    { screen: 'SettingsScreen',   resource: 'toggle_time_tracking',   state: 'DORMANT',   lastInteraction: daysAgo(27), firstSeen: daysAgo(50) },
    { screen: 'SettingsScreen',   resource: 'btn_labor_law_rules',    state: 'DEAD',      lastInteraction: null,        firstSeen: daysAgo(51) },
    { screen: 'SettingsScreen',   resource: 'btn_integration_sync',   state: 'DEAD',      lastInteraction: null,        firstSeen: daysAgo(51) },
    { screen: 'SettingsScreen',   resource: 'btn_white_label',        state: 'DEAD',      lastInteraction: null,        firstSeen: daysAgo(50) },
  ]

  const staffAllRows: AggRow[] = []

  for (const f of staffFeatures) {
    const id = fid(f.screen, f.resource)
    await prisma.feature.create({
      data: {
        id,
        appId: staffScheduler.id,
        elementType: 'View',
        resourceName: f.resource,
        screenName: f.screen,
        state: f.state,
        firstSeen: f.firstSeen,
        lastInteraction: f.lastInteraction,
      },
    })

    const aggFn = f.state === 'THRIVING' ? thrivingAggregates
      : f.state === 'DECLINING' ? decliningAggregates
      : f.state === 'DORMANT'   ? dormantAggregates
      : deadAggregates

    const rows = aggFn(id, staffScheduler.id)
    await prisma.dailyAggregate.createMany({ data: rows })
    staffAllRows.push(...rows)
    await seedWeeklyAggregates(id, rows)

    if (f.state === 'THRIVING') {
      await prisma.stateTransition.create({ data: { featureId: id, oldState: null, newState: 'THRIVING', changedAt: f.firstSeen, reason: 'Feature first seen' } })
    } else if (f.state === 'DECLINING') {
      await prisma.stateTransition.createMany({ data: [
        { featureId: id, oldState: null,       newState: 'THRIVING',  changedAt: f.firstSeen, reason: 'Feature first seen' },
        { featureId: id, oldState: 'THRIVING', newState: 'DECLINING', changedAt: daysAgo(22), reason: 'Interaction rate fell below 2% for 7 days' },
      ]})
    } else if (f.state === 'DORMANT') {
      await prisma.stateTransition.createMany({ data: [
        { featureId: id, oldState: null,        newState: 'THRIVING',  changedAt: f.firstSeen, reason: 'Feature first seen' },
        { featureId: id, oldState: 'THRIVING',  newState: 'DECLINING', changedAt: daysAgo(32), reason: 'Interaction rate fell below 2% for 7 days' },
        { featureId: id, oldState: 'DECLINING', newState: 'DORMANT',   changedAt: daysAgo(16), reason: 'Interaction rate below 1% for 14 days' },
      ]})
    } else {
      await prisma.stateTransition.createMany({ data: [
        { featureId: id, oldState: null,        newState: 'THRIVING',  changedAt: f.firstSeen, reason: 'Feature first seen' },
        { featureId: id, oldState: 'THRIVING',  newState: 'DECLINING', changedAt: daysAgo(45), reason: 'Interaction rate fell below 2% for 7 days' },
        { featureId: id, oldState: 'DECLINING', newState: 'DORMANT',   changedAt: daysAgo(33), reason: 'Interaction rate below 1% for 14 days' },
        { featureId: id, oldState: 'DORMANT',   newState: 'DEAD',      changedAt: daysAgo(5),  reason: 'Zero interactions for 30 days' },
      ]})
    }
  }

  await seedAppDailyStats(staffScheduler.id, staffAllRows)
  console.log(`✓ StaffScheduler — ${staffFeatures.length} features`)
```

- [ ] **Step 2: Verify TypeScript compiles**

```bash
cd server && npx tsc --noEmit
```
Expected: no output.

- [ ] **Step 3: Commit**

```bash
git add server/prisma/seed.ts
git commit -m "feat(seed): add StaffScheduler (35 features)"
```

---

### Task 5: Run production seed + record TaskFlow credentials

**Files:**
- Modify: `gradle.properties` (project root) — add `FP_API_KEY` and `FP_APP_ID` after seed runs

**Interfaces:**
- Consumes: completed `server/prisma/seed.ts` from Tasks 1–4
- Produces: all 6 apps + their features/aggregates written to production DB; `gradle.properties` updated with real TaskFlow credentials

- [ ] **Step 1: Run the seed against production**

The production DATABASE_URL is the Railway PostgreSQL connection string. Set it as an environment variable inline (never commit it):

```bash
cd server
DATABASE_URL="postgresql://postgres:<password>@reseau.proxy.rlwy.net:18004/railway" \
  npx ts-node prisma/seed.ts tamaraloni11@gmail.com
```

Expected output (order may vary):
```
Seeding for: tamaraloni11@gmail.com
✓ ShopMate Pro — 12 features
✓ FitTrack — 10 features
✓ TaskFlow — 15 features
  TaskFlow apiKey: fp_<48 hex chars>
  TaskFlow appId:  <uuid>
✓ NoteSync — 34 features
✓ InvoicePro — 36 features
✓ StaffScheduler — 35 features
Seed complete.
```

If it fails with a connection error, verify the DATABASE_URL is correct (copy from Railway dashboard → Variables → `DATABASE_PUBLIC_URL`).

- [ ] **Step 2: Record TaskFlow credentials in `gradle.properties`**

Copy the printed `TaskFlow apiKey` and `TaskFlow appId` from the output. Open `gradle.properties` at the project root and append:

```properties
FP_API_KEY=fp_<value printed above>
FP_APP_ID=<uuid printed above>
```

- [ ] **Step 3: Commit**

```bash
git add gradle.properties
git commit -m "feat(demo-app): add TaskFlow SDK credentials to gradle.properties"
```

---

### Task 6: Demo app scaffolding — Application class, Manifest, resources

**Files:**
- Delete: `demo-app/src/main/kotlin/com/featurepulse/demo/DemoApplication.kt`
- Delete: `demo-app/src/main/kotlin/com/featurepulse/demo/HomeActivity.kt`
- Delete: `demo-app/src/main/kotlin/com/featurepulse/demo/ProfileActivity.kt`
- Delete: `demo-app/src/main/kotlin/com/featurepulse/demo/ProductFragment.kt`
- Delete: `demo-app/src/main/kotlin/com/featurepulse/demo/SettingsActivity.kt`
- Delete: `demo-app/src/main/res/layout/activity_home.xml`
- Delete: `demo-app/src/main/res/layout/activity_profile.xml`
- Delete: `demo-app/src/main/res/layout/activity_settings.xml`
- Delete: `demo-app/src/main/res/layout/fragment_product.xml`
- Create: `demo-app/src/main/kotlin/com/featurepulse/demo/TaskFlowApplication.kt`
- Create: `demo-app/src/main/res/values/strings.xml`
- Create: `demo-app/src/main/res/values/themes.xml`
- Modify: `demo-app/src/main/AndroidManifest.xml`

**Interfaces:**
- Produces: `TaskFlowApplication` class (reads `BuildConfig.FP_API_KEY` / `FP_APP_ID`, sets server URL to production); manifest declares 4 activities with TaskListActivity as launcher; `res/values/` provides `app_name`, `app_theme`

- [ ] **Step 1: Delete all old source files and layouts**

```bash
rm demo-app/src/main/kotlin/com/featurepulse/demo/DemoApplication.kt
rm demo-app/src/main/kotlin/com/featurepulse/demo/HomeActivity.kt
rm demo-app/src/main/kotlin/com/featurepulse/demo/ProfileActivity.kt
rm demo-app/src/main/kotlin/com/featurepulse/demo/ProductFragment.kt
rm demo-app/src/main/kotlin/com/featurepulse/demo/SettingsActivity.kt
rm demo-app/src/main/res/layout/activity_home.xml
rm demo-app/src/main/res/layout/activity_profile.xml
rm demo-app/src/main/res/layout/activity_settings.xml
rm demo-app/src/main/res/layout/fragment_product.xml
```

- [ ] **Step 2: Create `demo-app/src/main/kotlin/com/featurepulse/demo/TaskFlowApplication.kt`**

```kotlin
package com.featurepulse.demo

import android.app.Application
import com.featurepulse.FeaturePulse
import com.featurepulse.PulseConfig
import java.util.concurrent.TimeUnit

class TaskFlowApplication : Application() {
    override fun onCreate() {
        super.onCreate()
        FeaturePulse.init(
            this,
            PulseConfig.Builder()
                .setApiKey(BuildConfig.FP_API_KEY.ifBlank { "REPLACE_ME" })
                .setAppId(BuildConfig.FP_APP_ID.ifBlank { packageName })
                .setServerUrl("https://featurepulse.up.railway.app")
                .setBatchSize(50)
                .setSyncInterval(1, TimeUnit.MINUTES)
                .build()
        )
    }
}
```

- [ ] **Step 3: Create `demo-app/src/main/res/values/strings.xml`**

```xml
<?xml version="1.0" encoding="utf-8"?>
<resources>
    <string name="app_name">TaskFlow</string>
    <string name="title_task_list">My Tasks</string>
    <string name="title_task_detail">Task Detail</string>
    <string name="title_projects">Projects</string>
    <string name="title_settings">Settings</string>
</resources>
```

- [ ] **Step 4: Create `demo-app/src/main/res/values/themes.xml`**

```xml
<?xml version="1.0" encoding="utf-8"?>
<resources>
    <style name="Theme.TaskFlow" parent="Theme.MaterialComponents.Light.DarkActionBar">
        <item name="colorPrimary">#1976D2</item>
        <item name="colorPrimaryVariant">#1565C0</item>
        <item name="colorOnPrimary">#FFFFFF</item>
        <item name="colorSecondary">#42A5F5</item>
    </style>
</resources>
```

- [ ] **Step 5: Replace `demo-app/src/main/AndroidManifest.xml`**

```xml
<?xml version="1.0" encoding="utf-8"?>
<manifest xmlns:android="http://schemas.android.com/apk/res/android">
    <uses-permission android:name="android.permission.INTERNET" />
    <uses-permission android:name="android.permission.ACCESS_NETWORK_STATE" />

    <application
        android:name=".TaskFlowApplication"
        android:label="@string/app_name"
        android:theme="@style/Theme.TaskFlow">

        <activity
            android:name=".TaskListActivity"
            android:exported="true"
            android:label="@string/title_task_list">
            <intent-filter>
                <action android:name="android.intent.action.MAIN" />
                <category android:name="android.intent.category.LAUNCHER" />
            </intent-filter>
        </activity>

        <activity android:name=".TaskDetailActivity" android:label="@string/title_task_detail" />
        <activity android:name=".ProjectActivity"    android:label="@string/title_projects" />
        <activity android:name=".SettingsActivity"   android:label="@string/title_settings" />
    </application>
</manifest>
```

- [ ] **Step 6: Verify the project compiles (no Kotlin sources yet — just check for resource errors)**

```bash
./gradlew :demo-app:processDebugResources
```
Expected: BUILD SUCCESSFUL (warnings about missing activity classes are fine at this stage).

- [ ] **Step 7: Commit**

```bash
git add demo-app/src/main/
git commit -m "feat(demo-app): replace ShopDemo scaffold with TaskFlow (app class, manifest, resources)"
```

---

### Task 7: TaskListActivity — launcher screen with task list

**Files:**
- Create: `demo-app/src/main/res/layout/activity_task_list.xml`
- Create: `demo-app/src/main/res/layout/item_task.xml`
- Create: `demo-app/src/main/kotlin/com/featurepulse/demo/TaskListActivity.kt`

**Interfaces:**
- Produces: `TaskListActivity` (launcher); exposes views `btn_create_task` (FAB), `btn_search` (SearchView in toolbar), `btn_filter` (Chip group), `btn_sort` (toolbar menu item); tapping a task row → `TaskDetailActivity`; toolbar overflow "Projects" → `ProjectActivity`; toolbar overflow "Settings" → `SettingsActivity`

- [ ] **Step 1: Create `demo-app/src/main/res/layout/activity_task_list.xml`**

```xml
<?xml version="1.0" encoding="utf-8"?>
<androidx.coordinatorlayout.widget.CoordinatorLayout
    xmlns:android="http://schemas.android.com/apk/res/android"
    xmlns:app="http://schemas.android.com/apk/res-auto"
    android:layout_width="match_parent"
    android:layout_height="match_parent">

    <com.google.android.material.appbar.AppBarLayout
        android:layout_width="match_parent"
        android:layout_height="wrap_content">

        <androidx.appcompat.widget.Toolbar
            android:id="@+id/toolbar"
            android:layout_width="match_parent"
            android:layout_height="?attr/actionBarSize" />
    </com.google.android.material.appbar.AppBarLayout>

    <LinearLayout
        android:layout_width="match_parent"
        android:layout_height="match_parent"
        android:orientation="vertical"
        app:layout_behavior="@string/appbar_scrolling_view_behavior">

        <!-- btn_filter: chip group for All / Active / Completed -->
        <HorizontalScrollView
            android:layout_width="match_parent"
            android:layout_height="wrap_content"
            android:paddingHorizontal="8dp"
            android:paddingTop="8dp">

            <com.google.android.material.chip.ChipGroup
                android:id="@+id/btn_filter"
                android:layout_width="wrap_content"
                android:layout_height="wrap_content"
                app:singleSelection="true">

                <com.google.android.material.chip.Chip
                    android:id="@+id/chip_all"
                    style="@style/Widget.MaterialComponents.Chip.Choice"
                    android:layout_width="wrap_content"
                    android:layout_height="wrap_content"
                    android:text="All"
                    android:checked="true" />

                <com.google.android.material.chip.Chip
                    android:id="@+id/chip_active"
                    style="@style/Widget.MaterialComponents.Chip.Choice"
                    android:layout_width="wrap_content"
                    android:layout_height="wrap_content"
                    android:text="Active" />

                <com.google.android.material.chip.Chip
                    android:id="@+id/chip_completed"
                    style="@style/Widget.MaterialComponents.Chip.Choice"
                    android:layout_width="wrap_content"
                    android:layout_height="wrap_content"
                    android:text="Completed" />
            </com.google.android.material.chip.ChipGroup>
        </HorizontalScrollView>

        <androidx.recyclerview.widget.RecyclerView
            android:id="@+id/recycler_tasks"
            android:layout_width="match_parent"
            android:layout_height="0dp"
            android:layout_weight="1"
            android:padding="8dp"
            android:clipToPadding="false" />
    </LinearLayout>

    <!-- btn_create_task: FAB -->
    <com.google.android.material.floatingactionbutton.FloatingActionButton
        android:id="@+id/btn_create_task"
        android:layout_width="wrap_content"
        android:layout_height="wrap_content"
        android:layout_gravity="bottom|end"
        android:layout_margin="16dp"
        android:contentDescription="Create task"
        app:srcCompat="@android:drawable/ic_input_add" />

</androidx.coordinatorlayout.widget.CoordinatorLayout>
```

- [ ] **Step 2: Create `demo-app/src/main/res/layout/item_task.xml`**

```xml
<?xml version="1.0" encoding="utf-8"?>
<LinearLayout
    xmlns:android="http://schemas.android.com/apk/res/android"
    android:layout_width="match_parent"
    android:layout_height="wrap_content"
    android:orientation="horizontal"
    android:padding="12dp"
    android:gravity="center_vertical">

    <CheckBox
        android:id="@+id/check_done"
        android:layout_width="wrap_content"
        android:layout_height="wrap_content"
        android:layout_marginEnd="12dp" />

    <LinearLayout
        android:layout_width="0dp"
        android:layout_height="wrap_content"
        android:layout_weight="1"
        android:orientation="vertical">

        <TextView
            android:id="@+id/text_title"
            android:layout_width="match_parent"
            android:layout_height="wrap_content"
            android:textSize="16sp"
            android:textStyle="bold" />

        <TextView
            android:id="@+id/text_subtitle"
            android:layout_width="match_parent"
            android:layout_height="wrap_content"
            android:textSize="13sp"
            android:alpha="0.6" />
    </LinearLayout>
</LinearLayout>
```

- [ ] **Step 3: Create search menu — `demo-app/src/main/res/menu/menu_task_list.xml`**

```xml
<?xml version="1.0" encoding="utf-8"?>
<menu xmlns:android="http://schemas.android.com/apk/res/android"
    xmlns:app="http://schemas.android.com/apk/res-auto">

    <item
        android:id="@+id/btn_search"
        android:title="Search"
        android:icon="@android:drawable/ic_menu_search"
        app:showAsAction="ifRoom|collapseActionView"
        app:actionViewClass="androidx.appcompat.widget.SearchView" />

    <item
        android:id="@+id/btn_sort"
        android:title="Sort"
        app:showAsAction="never" />

    <item
        android:id="@+id/menu_projects"
        android:title="Projects"
        app:showAsAction="never" />

    <item
        android:id="@+id/menu_settings"
        android:title="Settings"
        app:showAsAction="never" />
</menu>
```

- [ ] **Step 4: Create `demo-app/src/main/kotlin/com/featurepulse/demo/TaskListActivity.kt`**

```kotlin
package com.featurepulse.demo

import android.content.Intent
import android.os.Bundle
import android.view.Menu
import android.view.MenuItem
import android.widget.Toast
import androidx.appcompat.app.AppCompatActivity
import androidx.appcompat.widget.SearchView
import androidx.recyclerview.widget.LinearLayoutManager
import androidx.recyclerview.widget.RecyclerView
import android.view.LayoutInflater
import android.view.View
import android.view.ViewGroup
import android.widget.CheckBox
import android.widget.TextView
import com.featurepulse.demo.databinding.ActivityTaskListBinding

data class Task(val title: String, val subtitle: String)

class TaskAdapter(
    private val tasks: List<Task>,
    private val onClick: (Task) -> Unit
) : RecyclerView.Adapter<TaskAdapter.VH>() {

    inner class VH(view: View) : RecyclerView.ViewHolder(view) {
        val title: TextView    = view.findViewById(R.id.text_title)
        val subtitle: TextView = view.findViewById(R.id.text_subtitle)
        val check: CheckBox    = view.findViewById(R.id.check_done)
    }

    override fun onCreateViewHolder(parent: ViewGroup, viewType: Int) =
        VH(LayoutInflater.from(parent.context).inflate(R.layout.item_task, parent, false))

    override fun getItemCount() = tasks.size

    override fun onBindViewHolder(holder: VH, position: Int) {
        val task = tasks[position]
        holder.title.text    = task.title
        holder.subtitle.text = task.subtitle
        holder.check.isChecked = false
        holder.itemView.setOnClickListener { onClick(task) }
    }
}

class TaskListActivity : AppCompatActivity() {
    private lateinit var binding: ActivityTaskListBinding

    private val tasks = listOf(
        Task("Design new onboarding flow",        "Due today · High priority"),
        Task("Fix crash on checkout screen",       "Due tomorrow · High priority"),
        Task("Write unit tests for auth module",   "Due in 2 days · Medium priority"),
        Task("Update README with API changes",     "Due in 3 days · Low priority"),
        Task("Review pull request #142",           "Due today · Medium priority"),
        Task("Set up CI pipeline",                 "Due in 5 days · Low priority"),
        Task("Migrate database to PostgreSQL",     "Due next week · High priority"),
        Task("Conduct user interviews",            "Due next week · Medium priority"),
    )

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        binding = ActivityTaskListBinding.inflate(layoutInflater)
        setContentView(binding.root)
        setSupportActionBar(binding.toolbar)
        title = getString(R.string.title_task_list)

        binding.recyclerTasks.layoutManager = LinearLayoutManager(this)
        binding.recyclerTasks.adapter = TaskAdapter(tasks) { task ->
            startActivity(Intent(this, TaskDetailActivity::class.java)
                .putExtra("task_title", task.title)
                .putExtra("task_subtitle", task.subtitle))
        }

        binding.btnCreateTask.setOnClickListener {
            Toast.makeText(this, "Create task — coming soon!", Toast.LENGTH_SHORT).show()
        }

        binding.btnFilter.setOnCheckedChangeListener { _, _ ->
            Toast.makeText(this, "Filter applied", Toast.LENGTH_SHORT).show()
        }
    }

    override fun onCreateOptionsMenu(menu: Menu): Boolean {
        menuInflater.inflate(R.menu.menu_task_list, menu)
        val searchItem = menu.findItem(R.id.btn_search)
        val searchView = searchItem.actionView as SearchView
        searchView.queryHint = "Search tasks…"
        return true
    }

    override fun onOptionsItemSelected(item: MenuItem): Boolean {
        return when (item.itemId) {
            R.id.btn_sort      -> { Toast.makeText(this, "Sort: Name / Date / Priority", Toast.LENGTH_SHORT).show(); true }
            R.id.menu_projects -> { startActivity(Intent(this, ProjectActivity::class.java)); true }
            R.id.menu_settings -> { startActivity(Intent(this, SettingsActivity::class.java)); true }
            else               -> super.onOptionsItemSelected(item)
        }
    }
}
```

- [ ] **Step 5: Verify Kotlin compiles**

```bash
./gradlew :demo-app:compileDebugKotlin
```
Expected: BUILD SUCCESSFUL.

- [ ] **Step 6: Commit**

```bash
git add demo-app/src/main/
git commit -m "feat(demo-app): add TaskListActivity with task RecyclerView"
```

---

### Task 8: TaskDetailActivity

**Files:**
- Create: `demo-app/src/main/res/layout/activity_task_detail.xml`
- Create: `demo-app/src/main/kotlin/com/featurepulse/demo/TaskDetailActivity.kt`

**Interfaces:**
- Consumes: `task_title` and `task_subtitle` String extras from `TaskListActivity`
- Produces: `TaskDetailActivity` with views `btn_complete`, `btn_set_priority`, `btn_set_reminder`, `btn_share_task`, `btn_attach_file`

- [ ] **Step 1: Create `demo-app/src/main/res/layout/activity_task_detail.xml`**

```xml
<?xml version="1.0" encoding="utf-8"?>
<ScrollView
    xmlns:android="http://schemas.android.com/apk/res/android"
    android:layout_width="match_parent"
    android:layout_height="match_parent">

    <LinearLayout
        android:layout_width="match_parent"
        android:layout_height="wrap_content"
        android:orientation="vertical"
        android:padding="16dp">

        <TextView
            android:id="@+id/text_task_title"
            android:layout_width="match_parent"
            android:layout_height="wrap_content"
            android:textSize="22sp"
            android:textStyle="bold"
            android:layout_marginBottom="4dp" />

        <TextView
            android:id="@+id/text_task_subtitle"
            android:layout_width="match_parent"
            android:layout_height="wrap_content"
            android:textSize="14sp"
            android:alpha="0.6"
            android:layout_marginBottom="24dp" />

        <!-- btn_complete -->
        <Button
            android:id="@+id/btn_complete"
            android:layout_width="match_parent"
            android:layout_height="wrap_content"
            android:text="Mark as Complete"
            android:layout_marginBottom="8dp" />

        <!-- btn_set_priority -->
        <com.google.android.material.button.MaterialButtonToggleGroup
            android:id="@+id/btn_set_priority"
            android:layout_width="match_parent"
            android:layout_height="wrap_content"
            android:layout_marginBottom="16dp">

            <Button
                android:id="@+id/priority_low"
                style="?attr/materialButtonOutlinedStyle"
                android:layout_width="0dp"
                android:layout_height="wrap_content"
                android:layout_weight="1"
                android:text="Low" />

            <Button
                android:id="@+id/priority_medium"
                style="?attr/materialButtonOutlinedStyle"
                android:layout_width="0dp"
                android:layout_height="wrap_content"
                android:layout_weight="1"
                android:text="Medium" />

            <Button
                android:id="@+id/priority_high"
                style="?attr/materialButtonOutlinedStyle"
                android:layout_width="0dp"
                android:layout_height="wrap_content"
                android:layout_weight="1"
                android:text="High" />
        </com.google.android.material.button.MaterialButtonToggleGroup>

        <!-- btn_set_reminder -->
        <Button
            android:id="@+id/btn_set_reminder"
            style="@style/Widget.MaterialComponents.Button.OutlinedButton"
            android:layout_width="match_parent"
            android:layout_height="wrap_content"
            android:text="Set Reminder"
            android:layout_marginBottom="8dp" />

        <!-- btn_share_task -->
        <Button
            android:id="@+id/btn_share_task"
            style="@style/Widget.MaterialComponents.Button.OutlinedButton"
            android:layout_width="match_parent"
            android:layout_height="wrap_content"
            android:text="Share Task"
            android:layout_marginBottom="8dp" />

        <!-- btn_attach_file -->
        <Button
            android:id="@+id/btn_attach_file"
            style="@style/Widget.MaterialComponents.Button.OutlinedButton"
            android:layout_width="match_parent"
            android:layout_height="wrap_content"
            android:text="Attach File"
            android:layout_marginBottom="8dp" />

    </LinearLayout>
</ScrollView>
```

- [ ] **Step 2: Create `demo-app/src/main/kotlin/com/featurepulse/demo/TaskDetailActivity.kt`**

```kotlin
package com.featurepulse.demo

import android.os.Bundle
import android.widget.Toast
import androidx.appcompat.app.AppCompatActivity
import com.featurepulse.demo.databinding.ActivityTaskDetailBinding

class TaskDetailActivity : AppCompatActivity() {
    private lateinit var binding: ActivityTaskDetailBinding

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        binding = ActivityTaskDetailBinding.inflate(layoutInflater)
        setContentView(binding.root)
        supportActionBar?.setDisplayHomeAsUpEnabled(true)

        binding.textTaskTitle.text    = intent.getStringExtra("task_title")    ?: "Task"
        binding.textTaskSubtitle.text = intent.getStringExtra("task_subtitle") ?: ""

        binding.btnComplete.setOnClickListener {
            binding.btnComplete.text = "Completed!"
            binding.btnComplete.isEnabled = false
            Toast.makeText(this, "Task marked complete", Toast.LENGTH_SHORT).show()
        }

        binding.btnSetPriority.addOnButtonCheckedListener { _, _, _ ->
            Toast.makeText(this, "Priority updated", Toast.LENGTH_SHORT).show()
        }

        binding.btnSetReminder.setOnClickListener {
            Toast.makeText(this, "Reminder set for tomorrow 9 AM", Toast.LENGTH_SHORT).show()
        }

        binding.btnShareTask.setOnClickListener {
            Toast.makeText(this, "Share via…", Toast.LENGTH_SHORT).show()
        }

        binding.btnAttachFile.setOnClickListener {
            Toast.makeText(this, "Attach file…", Toast.LENGTH_SHORT).show()
        }
    }

    override fun onSupportNavigateUp(): Boolean { finish(); return true }
}
```

- [ ] **Step 3: Verify Kotlin compiles**

```bash
./gradlew :demo-app:compileDebugKotlin
```
Expected: BUILD SUCCESSFUL.

- [ ] **Step 4: Commit**

```bash
git add demo-app/src/main/
git commit -m "feat(demo-app): add TaskDetailActivity with priority toggle and action buttons"
```

---

### Task 9: ProjectActivity + SettingsActivity

**Files:**
- Create: `demo-app/src/main/res/layout/activity_project.xml`
- Create: `demo-app/src/main/res/layout/item_project.xml`
- Create: `demo-app/src/main/res/menu/menu_project.xml`
- Create: `demo-app/src/main/kotlin/com/featurepulse/demo/ProjectActivity.kt`
- Create: `demo-app/src/main/res/layout/activity_settings.xml`
- Create: `demo-app/src/main/kotlin/com/featurepulse/demo/SettingsActivity.kt`

**Interfaces:**
- Produces: `ProjectActivity` with views `btn_new_project` (FAB), `btn_share_project` (toolbar menu), `btn_export_tasks` (toolbar menu); `SettingsActivity` with views `toggle_notifications`, `toggle_dark_mode`, `btn_sync_calendar`

- [ ] **Step 1: Create `demo-app/src/main/res/layout/item_project.xml`**

```xml
<?xml version="1.0" encoding="utf-8"?>
<LinearLayout
    xmlns:android="http://schemas.android.com/apk/res/android"
    android:layout_width="match_parent"
    android:layout_height="wrap_content"
    android:orientation="vertical"
    android:padding="16dp">

    <TextView
        android:id="@+id/text_project_name"
        android:layout_width="match_parent"
        android:layout_height="wrap_content"
        android:textSize="16sp"
        android:textStyle="bold" />

    <TextView
        android:id="@+id/text_project_tasks"
        android:layout_width="match_parent"
        android:layout_height="wrap_content"
        android:textSize="13sp"
        android:alpha="0.6" />
</LinearLayout>
```

- [ ] **Step 2: Create `demo-app/src/main/res/layout/activity_project.xml`**

```xml
<?xml version="1.0" encoding="utf-8"?>
<androidx.coordinatorlayout.widget.CoordinatorLayout
    xmlns:android="http://schemas.android.com/apk/res/android"
    xmlns:app="http://schemas.android.com/apk/res-auto"
    android:layout_width="match_parent"
    android:layout_height="match_parent">

    <com.google.android.material.appbar.AppBarLayout
        android:layout_width="match_parent"
        android:layout_height="wrap_content">

        <androidx.appcompat.widget.Toolbar
            android:id="@+id/toolbar"
            android:layout_width="match_parent"
            android:layout_height="?attr/actionBarSize" />
    </com.google.android.material.appbar.AppBarLayout>

    <androidx.recyclerview.widget.RecyclerView
        android:id="@+id/recycler_projects"
        android:layout_width="match_parent"
        android:layout_height="match_parent"
        android:padding="8dp"
        android:clipToPadding="false"
        app:layout_behavior="@string/appbar_scrolling_view_behavior" />

    <!-- btn_new_project -->
    <com.google.android.material.floatingactionbutton.FloatingActionButton
        android:id="@+id/btn_new_project"
        android:layout_width="wrap_content"
        android:layout_height="wrap_content"
        android:layout_gravity="bottom|end"
        android:layout_margin="16dp"
        android:contentDescription="New project"
        app:srcCompat="@android:drawable/ic_input_add" />

</androidx.coordinatorlayout.widget.CoordinatorLayout>
```

- [ ] **Step 3: Create `demo-app/src/main/res/menu/menu_project.xml`**

```xml
<?xml version="1.0" encoding="utf-8"?>
<menu xmlns:android="http://schemas.android.com/apk/res/android"
    xmlns:app="http://schemas.android.com/apk/res-auto">

    <!-- btn_share_project -->
    <item
        android:id="@+id/btn_share_project"
        android:title="Share Project"
        app:showAsAction="never" />

    <!-- btn_export_tasks -->
    <item
        android:id="@+id/btn_export_tasks"
        android:title="Export Tasks"
        app:showAsAction="never" />
</menu>
```

- [ ] **Step 4: Create `demo-app/src/main/kotlin/com/featurepulse/demo/ProjectActivity.kt`**

```kotlin
package com.featurepulse.demo

import android.os.Bundle
import android.view.LayoutInflater
import android.view.Menu
import android.view.MenuItem
import android.view.View
import android.view.ViewGroup
import android.widget.TextView
import android.widget.Toast
import androidx.appcompat.app.AppCompatActivity
import androidx.recyclerview.widget.LinearLayoutManager
import androidx.recyclerview.widget.RecyclerView
import com.featurepulse.demo.databinding.ActivityProjectBinding

data class Project(val name: String, val taskCount: String)

class ProjectAdapter(private val projects: List<Project>) : RecyclerView.Adapter<ProjectAdapter.VH>() {
    inner class VH(view: View) : RecyclerView.ViewHolder(view) {
        val name: TextView  = view.findViewById(R.id.text_project_name)
        val tasks: TextView = view.findViewById(R.id.text_project_tasks)
    }
    override fun onCreateViewHolder(parent: ViewGroup, viewType: Int) =
        VH(LayoutInflater.from(parent.context).inflate(R.layout.item_project, parent, false))
    override fun getItemCount() = projects.size
    override fun onBindViewHolder(holder: VH, position: Int) {
        holder.name.text  = projects[position].name
        holder.tasks.text = projects[position].taskCount
    }
}

class ProjectActivity : AppCompatActivity() {
    private lateinit var binding: ActivityProjectBinding

    private val projects = listOf(
        Project("Mobile App v2.0",  "8 tasks · 3 active"),
        Project("Backend Refactor", "12 tasks · 5 active"),
        Project("Design System",    "5 tasks · 2 active"),
        Project("Q3 Marketing",     "7 tasks · 1 active"),
    )

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        binding = ActivityProjectBinding.inflate(layoutInflater)
        setContentView(binding.root)
        setSupportActionBar(binding.toolbar)
        supportActionBar?.setDisplayHomeAsUpEnabled(true)

        binding.recyclerProjects.layoutManager = LinearLayoutManager(this)
        binding.recyclerProjects.adapter = ProjectAdapter(projects)

        binding.btnNewProject.setOnClickListener {
            Toast.makeText(this, "New project — coming soon!", Toast.LENGTH_SHORT).show()
        }
    }

    override fun onCreateOptionsMenu(menu: Menu): Boolean {
        menuInflater.inflate(R.menu.menu_project, menu)
        return true
    }

    override fun onOptionsItemSelected(item: MenuItem): Boolean {
        return when (item.itemId) {
            R.id.btn_share_project -> { Toast.makeText(this, "Share project link", Toast.LENGTH_SHORT).show(); true }
            R.id.btn_export_tasks  -> { Toast.makeText(this, "Exporting tasks…",   Toast.LENGTH_SHORT).show(); true }
            android.R.id.home      -> { finish(); true }
            else                   -> super.onOptionsItemSelected(item)
        }
    }
}
```

- [ ] **Step 5: Create `demo-app/src/main/res/layout/activity_settings.xml`**

```xml
<?xml version="1.0" encoding="utf-8"?>
<LinearLayout
    xmlns:android="http://schemas.android.com/apk/res/android"
    android:layout_width="match_parent"
    android:layout_height="match_parent"
    android:orientation="vertical"
    android:padding="16dp">

    <TextView
        android:layout_width="match_parent"
        android:layout_height="wrap_content"
        android:text="Notifications"
        android:textSize="16sp"
        android:textStyle="bold"
        android:layout_marginBottom="4dp" />

    <!-- toggle_notifications -->
    <com.google.android.material.switchmaterial.SwitchMaterial
        android:id="@+id/toggle_notifications"
        android:layout_width="match_parent"
        android:layout_height="wrap_content"
        android:text="Push notifications"
        android:checked="true"
        android:layout_marginBottom="24dp" />

    <TextView
        android:layout_width="match_parent"
        android:layout_height="wrap_content"
        android:text="Appearance"
        android:textSize="16sp"
        android:textStyle="bold"
        android:layout_marginBottom="4dp" />

    <!-- toggle_dark_mode -->
    <com.google.android.material.switchmaterial.SwitchMaterial
        android:id="@+id/toggle_dark_mode"
        android:layout_width="match_parent"
        android:layout_height="wrap_content"
        android:text="Dark mode"
        android:checked="false"
        android:layout_marginBottom="24dp" />

    <TextView
        android:layout_width="match_parent"
        android:layout_height="wrap_content"
        android:text="Integrations"
        android:textSize="16sp"
        android:textStyle="bold"
        android:layout_marginBottom="4dp" />

    <!-- btn_sync_calendar -->
    <Button
        android:id="@+id/btn_sync_calendar"
        style="@style/Widget.MaterialComponents.Button.OutlinedButton"
        android:layout_width="match_parent"
        android:layout_height="wrap_content"
        android:text="Sync with Calendar" />

</LinearLayout>
```

- [ ] **Step 6: Create `demo-app/src/main/kotlin/com/featurepulse/demo/SettingsActivity.kt`**

```kotlin
package com.featurepulse.demo

import android.os.Bundle
import android.widget.Toast
import androidx.appcompat.app.AppCompatActivity
import com.featurepulse.demo.databinding.ActivitySettingsBinding

class SettingsActivity : AppCompatActivity() {
    private lateinit var binding: ActivitySettingsBinding

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        binding = ActivitySettingsBinding.inflate(layoutInflater)
        setContentView(binding.root)
        supportActionBar?.setDisplayHomeAsUpEnabled(true)

        binding.toggleNotifications.setOnCheckedChangeListener { _, isChecked ->
            Toast.makeText(this, if (isChecked) "Notifications on" else "Notifications off", Toast.LENGTH_SHORT).show()
        }

        binding.toggleDarkMode.setOnCheckedChangeListener { _, isChecked ->
            Toast.makeText(this, if (isChecked) "Dark mode on" else "Dark mode off", Toast.LENGTH_SHORT).show()
        }

        binding.btnSyncCalendar.setOnClickListener {
            Toast.makeText(this, "Calendar sync — coming soon!", Toast.LENGTH_SHORT).show()
        }
    }

    override fun onSupportNavigateUp(): Boolean { finish(); return true }
}
```

- [ ] **Step 7: Full build verification**

```bash
./gradlew :demo-app:assembleDebug
```
Expected: BUILD SUCCESSFUL with an APK at `demo-app/build/outputs/apk/debug/demo-app-debug.apk`.

- [ ] **Step 8: Commit**

```bash
git add demo-app/src/main/
git commit -m "feat(demo-app): add ProjectActivity and SettingsActivity — TaskFlow demo complete"
```
