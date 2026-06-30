# Spec: Production Seed + TaskFlow Demo App

**Date:** 2026-06-30  
**Scope:** Two tightly coupled deliverables — a production DB seed with 6 realistic apps and a TaskFlow Android demo app whose screen/resource names match the seed exactly.

---

## 1. Production Seed

### Approach

Extend `server/prisma/seed.ts` with 4 new apps (TaskFlow, NoteSync, InvoicePro, StaffScheduler), following the exact same pattern as the existing ShopMate Pro and FitTrack entries.

Run via:
```bash
cd server
DATABASE_URL="postgresql://postgres:OHJlGOLNuvbyIropAUnBiuvyYGWctnWH@reseau.proxy.rlwy.net:18004/railway" \
  npx ts-node prisma/seed.ts tamaraloni11@gmail.com
```

The script is idempotent — it deletes apps by name before re-seeding. The `deleteMany` clause must include all 6 app names.

### Fingerprint Fix

`seed.ts` currently generates fingerprints as `SHA256(screen + resource)` with no separator. The SDK generates them as `SHA256("screen:resource")` (colon). **Update `fid()` in seed.ts** to use `screen + ":" + resource` so live SDK events match pre-seeded feature IDs. This is safe — ShopMate Pro and FitTrack are seed-only; no real SDK app uses their fingerprints.

### State Distribution

| App | THRIVING | DECLINING | DORMANT | DEAD | Total |
|-----|----------|-----------|---------|------|-------|
| TaskFlow | 5 | 3 | 3 | 4 | 15 |
| NoteSync | 9 | 7 | 6 | 12 | 34 |
| InvoicePro | 9 | 8 | 7 | 12 | 36 |
| StaffScheduler | 9 | 7 | 7 | 12 | 35 |

All apps: 60 days of `DailyAggregate`, `WeeklyAggregate`, `AppDailyStats`, and `StateTransition` history.

---

## 2. Feature Lists

### TaskFlow (15 features) — also the demo app

Screen names are the Activity's `javaClass.simpleName` (what the SDK reports at runtime).

| Screen (= Activity class name) | Resource ID | State |
|--------------------------------|-------------|-------|
| `TaskListActivity` | `btn_create_task` | THRIVING |
| `TaskListActivity` | `btn_search` | THRIVING |
| `TaskListActivity` | `btn_filter` | DECLINING |
| `TaskListActivity` | `btn_sort` | DORMANT |
| `TaskDetailActivity` | `btn_complete` | THRIVING |
| `TaskDetailActivity` | `btn_set_priority` | DECLINING |
| `TaskDetailActivity` | `btn_set_reminder` | DORMANT |
| `TaskDetailActivity` | `btn_share_task` | DEAD |
| `TaskDetailActivity` | `btn_attach_file` | DEAD |
| `ProjectActivity` | `btn_new_project` | THRIVING |
| `ProjectActivity` | `btn_share_project` | DEAD |
| `ProjectActivity` | `btn_export_tasks` | DORMANT |
| `SettingsActivity` | `toggle_notifications` | THRIVING |
| `SettingsActivity` | `toggle_dark_mode` | DECLINING |
| `SettingsActivity` | `btn_sync_calendar` | DEAD |

### NoteSync (34 features)

| Screen | Resource ID | State |
|--------|-------------|-------|
| `NoteListScreen` | `btn_create_note` | THRIVING |
| `NoteListScreen` | `btn_search` | THRIVING |
| `NoteListScreen` | `fab_new_note` | THRIVING |
| `NoteListScreen` | `toggle_grid_view` | DECLINING |
| `NoteListScreen` | `btn_sort_notes` | DORMANT |
| `NoteListScreen` | `btn_select_all` | DEAD |
| `NoteListScreen` | `btn_import` | DEAD |
| `EditorScreen` | `btn_save` | THRIVING |
| `EditorScreen` | `btn_bold` | THRIVING |
| `EditorScreen` | `btn_insert_checklist` | THRIVING |
| `EditorScreen` | `btn_italic` | DECLINING |
| `EditorScreen` | `btn_underline` | DECLINING |
| `EditorScreen` | `btn_insert_image` | DORMANT |
| `EditorScreen` | `btn_word_count` | DORMANT |
| `EditorScreen` | `btn_share_note` | DEAD |
| `EditorScreen` | `btn_export_pdf` | DEAD |
| `EditorScreen` | `btn_voice_input` | DEAD |
| `EditorScreen` | `btn_insert_table` | DEAD |
| `TagsScreen` | `btn_create_tag` | THRIVING |
| `TagsScreen` | `btn_rename_tag` | DECLINING |
| `TagsScreen` | `btn_delete_tag` | DECLINING |
| `TagsScreen` | `btn_tag_color` | DORMANT |
| `TagsScreen` | `btn_merge_tags` | DEAD |
| `SearchScreen` | `field_search` | THRIVING |
| `SearchScreen` | `btn_filter_by_tag` | DECLINING |
| `SearchScreen` | `btn_filter_by_date` | DORMANT |
| `SearchScreen` | `btn_save_search` | DEAD |
| `SearchScreen` | `toggle_search_content` | DEAD |
| `SettingsScreen` | `toggle_auto_sync` | THRIVING |
| `SettingsScreen` | `toggle_dark_mode` | DECLINING |
| `SettingsScreen` | `toggle_biometric_lock` | DORMANT |
| `SettingsScreen` | `btn_export_all` | DEAD |
| `SettingsScreen` | `btn_clear_cache` | DEAD |
| `SettingsScreen` | `btn_backup_now` | DEAD |

### InvoicePro (36 features)

| Screen | Resource ID | State |
|--------|-------------|-------|
| `DashboardScreen` | `card_revenue_summary` | THRIVING |
| `DashboardScreen` | `btn_create_invoice` | THRIVING |
| `DashboardScreen` | `chart_monthly_revenue` | THRIVING |
| `DashboardScreen` | `btn_view_overdue` | DECLINING |
| `DashboardScreen` | `card_pending_count` | DECLINING |
| `DashboardScreen` | `btn_refresh_dashboard` | DORMANT |
| `DashboardScreen` | `widget_tax_summary` | DEAD |
| `CreateInvoiceScreen` | `btn_add_line_item` | THRIVING |
| `CreateInvoiceScreen` | `field_client_select` | THRIVING |
| `CreateInvoiceScreen` | `btn_save_draft` | THRIVING |
| `CreateInvoiceScreen` | `btn_send_invoice` | THRIVING |
| `CreateInvoiceScreen` | `btn_add_discount` | DECLINING |
| `CreateInvoiceScreen` | `btn_add_tax` | DECLINING |
| `CreateInvoiceScreen` | `btn_preview_pdf` | DECLINING |
| `CreateInvoiceScreen` | `btn_add_logo` | DORMANT |
| `CreateInvoiceScreen` | `btn_add_notes` | DORMANT |
| `CreateInvoiceScreen` | `btn_payment_terms` | DORMANT |
| `CreateInvoiceScreen` | `btn_recurring_setup` | DEAD |
| `CreateInvoiceScreen` | `btn_multi_currency` | DEAD |
| `ClientsScreen` | `btn_add_client` | THRIVING |
| `ClientsScreen` | `btn_search_clients` | THRIVING |
| `ClientsScreen` | `btn_client_history` | DECLINING |
| `ClientsScreen` | `btn_import_contacts` | DEAD |
| `ClientsScreen` | `btn_export_clients` | DEAD |
| `ClientsScreen` | `btn_merge_clients` | DEAD |
| `ClientsScreen` | `btn_client_portal` | DEAD |
| `ReportsScreen` | `btn_revenue_report` | DECLINING |
| `ReportsScreen` | `btn_tax_report` | DORMANT |
| `ReportsScreen` | `btn_custom_date_range` | DORMANT |
| `ReportsScreen` | `btn_export_report` | DEAD |
| `ReportsScreen` | `btn_schedule_report` | DEAD |
| `ReportsScreen` | `chart_client_breakdown` | DEAD |
| `SettingsScreen` | `btn_invoice_template` | DECLINING |
| `SettingsScreen` | `toggle_auto_reminder` | DORMANT |
| `SettingsScreen` | `btn_payment_gateway` | DEAD |
| `SettingsScreen` | `btn_signature_setup` | DEAD |

### StaffScheduler (35 features)

| Screen | Resource ID | State |
|--------|-------------|-------|
| `ScheduleScreen` | `btn_add_shift` | THRIVING |
| `ScheduleScreen` | `view_weekly_calendar` | THRIVING |
| `ScheduleScreen` | `btn_today` | THRIVING |
| `ScheduleScreen` | `btn_publish_schedule` | THRIVING |
| `ScheduleScreen` | `btn_copy_week` | DECLINING |
| `ScheduleScreen` | `toggle_month_view` | DORMANT |
| `ScheduleScreen` | `btn_export_schedule` | DEAD |
| `ShiftScreen` | `btn_assign_staff` | THRIVING |
| `ShiftScreen` | `btn_save_shift` | THRIVING |
| `ShiftScreen` | `field_shift_time` | THRIVING |
| `ShiftScreen` | `btn_repeat_shift` | DECLINING |
| `ShiftScreen` | `btn_add_break` | DECLINING |
| `ShiftScreen` | `btn_notify_staff` | DECLINING |
| `ShiftScreen` | `btn_shift_notes` | DORMANT |
| `ShiftScreen` | `toggle_overtime` | DORMANT |
| `ShiftScreen` | `btn_shift_template` | DORMANT |
| `ShiftScreen` | `btn_shift_cost` | DEAD |
| `ApprovalsScreen` | `btn_approve_request` | THRIVING |
| `ApprovalsScreen` | `btn_deny_request` | THRIVING |
| `ApprovalsScreen` | `btn_bulk_approve` | DECLINING |
| `ApprovalsScreen` | `btn_request_history` | DECLINING |
| `ApprovalsScreen` | `toggle_approval_required` | DORMANT |
| `ApprovalsScreen` | `btn_auto_approve` | DEAD |
| `ApprovalsScreen` | `btn_escalate_request` | DEAD |
| `StaffScreen` | `btn_add_staff` | THRIVING |
| `StaffScreen` | `btn_set_availability` | DORMANT |
| `StaffScreen` | `btn_staff_report` | DEAD |
| `StaffScreen` | `btn_import_staff` | DEAD |
| `StaffScreen` | `btn_staff_groups` | DEAD |
| `SettingsScreen` | `toggle_notifications` | THRIVING |
| `SettingsScreen` | `btn_pay_rates` | DECLINING |
| `SettingsScreen` | `toggle_time_tracking` | DORMANT |
| `SettingsScreen` | `btn_labor_law_rules` | DEAD |
| `SettingsScreen` | `btn_integration_sync` | DEAD |
| `SettingsScreen` | `btn_white_label` | DEAD |

---

## 3. TaskFlow Demo App

### Goal

Replace the existing generic demo-app with a TaskFlow-branded Android app. The app uses the FeaturePulse SDK (same repo, `sdk/` module) and reports to the production server. Resource IDs must match the seed table above exactly.

### Screens and Layout

Class names below are exact — the SDK uses `javaClass.simpleName` as the screen name, so renaming breaks the sync contract.

**`TaskListActivity`** (launcher)
- RecyclerView of 6–8 hardcoded tasks
- Toolbar with `@+id/btn_search` (SearchView) and `@+id/btn_sort` (menu item)
- FAB: `@+id/btn_create_task`
- Chip group: `@+id/btn_filter` (All / Active / Completed)
- Clicking a task → TaskDetailActivity
- Clicking chip "Projects" → ProjectActivity

**`TaskDetailActivity`**
- Task title + description (hardcoded)
- `@+id/btn_complete` (CheckBox or Button)
- `@+id/btn_set_priority` (low/med/high selector, e.g. RadioGroup)
- `@+id/btn_set_reminder` (Button, shows a Toast)
- `@+id/btn_share_task` (Button, shows a Toast)
- `@+id/btn_attach_file` (Button, shows a Toast)

**`ProjectActivity`**
- RecyclerView of 3–4 hardcoded projects
- `@+id/btn_new_project` (FAB)
- `@+id/btn_share_project` (toolbar menu item)
- `@+id/btn_export_tasks` (toolbar menu item)

**`SettingsActivity`**
- `@+id/toggle_notifications` (Switch)
- `@+id/toggle_dark_mode` (Switch)
- `@+id/btn_sync_calendar` (Button, shows a Toast)
- Accessible from TaskListActivity toolbar overflow menu

### SDK Wiring

`AndroidManifest.xml` `<meta-data>` entries:
- `com.featurepulse.sdk.API_KEY` — TaskFlow's `fp_` key from the seed (inserted at seed time, printed to console)
- `com.featurepulse.sdk.APP_ID` — TaskFlow's app ID from the seed (same)

The SDK auto-initializes via ContentProvider. No code changes to activities needed beyond ensuring all interactive views have the correct `android:id` values.

### UI Style

Minimal but clean — Material Design 3 components. Hardcoded data is fine; this is a demo vehicle, not a real app. No networking, no persistence beyond what the SDK does.

---

## 4. Sync Contract

The SDK derives screen names via `activity.javaClass.simpleName` and resource names via `view.resources.getResourceEntryName(view.id)`. Fingerprint = `SHA256("screenName:resourceName")`.

The following pairs are the **single source of truth** — they must appear identically in `seed.ts` (as the `screen`/`resource` arguments to `fid()`) and as `android:id` values in the demo app's XML layouts:

```
TaskListActivity   / btn_create_task
TaskListActivity   / btn_search
TaskListActivity   / btn_filter
TaskListActivity   / btn_sort
TaskDetailActivity / btn_complete
TaskDetailActivity / btn_set_priority
TaskDetailActivity / btn_set_reminder
TaskDetailActivity / btn_share_task
TaskDetailActivity / btn_attach_file
ProjectActivity    / btn_new_project
ProjectActivity    / btn_share_project
ProjectActivity    / btn_export_tasks
SettingsActivity   / toggle_notifications
SettingsActivity   / toggle_dark_mode
SettingsActivity   / btn_sync_calendar
```

---

## 5. Out of Scope

- No real task persistence (Room, SharedPreferences)
- No authentication in the demo app
- No changes to the portal or server code
- ShopMate Pro and FitTrack seed data is left as-is
