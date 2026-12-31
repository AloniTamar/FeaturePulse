// Demo data: npm run seed -- your@email.com
// Everything here is invented. States are not written directly: the real check decides them.
import crypto from 'crypto'
import bcrypt from 'bcryptjs'
import { prisma } from './db/client'
import { classifyAllFeatures } from './services/classification'

/** How people treat a feature: use it, see it and ignore it, never get to it, use it and stop, or it is brand new. */
type Kind = 'used' | 'ignored' | 'unreached' | 'left' | 'new'

const APPS: { name: string; packageName: string; screens: Record<string, Record<string, Kind>> }[] = [
  { name: 'ShopMate Pro', packageName: 'com.shopmate.pro', screens: {
    HomeScreen: { btn_search: 'used', carousel_categories: 'used', banner_promo: 'used' },
    ProductScreen: { btn_add_to_cart: 'used', btn_wishlist: 'used', btn_share: 'ignored' },
    CartScreen: { btn_checkout: 'used', field_promo_code: 'ignored' },
    ProfileScreen: { toggle_notifications: 'unreached', toggle_dark_mode: 'left' },
    OnboardingScreen: { btn_skip: 'ignored' },
    SearchScreen: { btn_voice_search: 'new' },
  } },
  { name: 'FitTrack', packageName: 'com.fittrack.app', screens: {
    DashboardScreen: { btn_start_workout: 'used', ring_weekly_goal: 'used', card_nutrition: 'used' },
    WorkoutScreen: { btn_pause: 'used', card_heart_rate: 'used', ctrl_music: 'ignored' },
    HistoryScreen: { btn_export: 'unreached', btn_share: 'ignored' },
    SettingsScreen: { toggle_biometrics: 'used', widget_customizer: 'new' },
  } },
  { name: 'TaskFlow', packageName: 'com.featurepulse.demo', screens: {
    TaskListActivity: { btn_create_task: 'used', btn_search: 'used', btn_filter: 'used', btn_sort: 'ignored' },
    TaskDetailActivity: { btn_complete: 'used', btn_set_priority: 'used', btn_set_reminder: 'ignored', btn_share_task: 'unreached', btn_attach_file: 'left' },
    ProjectActivity: { btn_new_project: 'used', btn_share_project: 'ignored', btn_export_tasks: 'ignored' },
    SettingsActivity: { toggle_notifications: 'used', toggle_dark_mode: 'used', btn_sync_calendar: 'new' },
  } },
  { name: 'NoteSync', packageName: 'com.notesync.app', screens: {
    NoteListScreen: { btn_create_note: 'used', btn_search: 'used', fab_new_note: 'used', toggle_grid_view: 'used', btn_sort_notes: 'ignored', btn_select_all: 'unreached', btn_import: 'left' },
    EditorScreen: { btn_save: 'used', btn_bold: 'used', btn_insert_checklist: 'used', btn_italic: 'used', btn_underline: 'used', btn_insert_image: 'ignored', btn_word_count: 'ignored', btn_share_note: 'ignored', btn_export_pdf: 'unreached', btn_voice_input: 'left', btn_insert_table: 'ignored' },
    TagsScreen: { btn_create_tag: 'used', btn_rename_tag: 'used', btn_delete_tag: 'used', btn_tag_color: 'ignored', btn_merge_tags: 'unreached' },
    SearchScreen: { field_search: 'used', btn_filter_by_tag: 'used', btn_filter_by_date: 'ignored', btn_save_search: 'left', toggle_search_content: 'ignored' },
    SettingsScreen: { toggle_auto_sync: 'used', toggle_dark_mode: 'used', toggle_biometric_lock: 'ignored', btn_export_all: 'unreached', btn_clear_cache: 'left', btn_backup_now: 'new' },
  } },
  { name: 'InvoicePro', packageName: 'com.invoicepro.app', screens: {
    DashboardScreen: { card_revenue_summary: 'used', btn_create_invoice: 'used', chart_monthly_revenue: 'used', btn_view_overdue: 'used', card_pending_count: 'used', btn_refresh_dashboard: 'ignored', widget_tax_summary: 'unreached' },
    CreateInvoiceScreen: { btn_add_line_item: 'used', field_client_select: 'used', btn_save_draft: 'used', btn_send_invoice: 'used', btn_add_discount: 'used', btn_add_tax: 'used', btn_preview_pdf: 'used', btn_add_logo: 'ignored', btn_add_notes: 'ignored', btn_payment_terms: 'ignored', btn_recurring_setup: 'left', btn_multi_currency: 'ignored' },
    ClientsScreen: { btn_add_client: 'used', btn_search_clients: 'used', btn_client_history: 'used', btn_import_contacts: 'unreached', btn_export_clients: 'left', btn_merge_clients: 'ignored', btn_client_portal: 'unreached' },
    ReportsScreen: { btn_revenue_report: 'used', btn_tax_report: 'ignored', btn_custom_date_range: 'ignored', btn_export_report: 'left', btn_schedule_report: 'ignored', chart_client_breakdown: 'unreached' },
    SettingsScreen: { btn_invoice_template: 'used', toggle_auto_reminder: 'ignored', btn_payment_gateway: 'left', btn_signature_setup: 'new' },
  } },
  { name: 'StaffScheduler', packageName: 'com.staffscheduler.app', screens: {
    ScheduleScreen: { btn_add_shift: 'used', view_weekly_calendar: 'used', btn_today: 'used', btn_publish_schedule: 'used', btn_copy_week: 'used', toggle_month_view: 'ignored', btn_export_schedule: 'unreached' },
    ShiftScreen: { btn_assign_staff: 'used', btn_save_shift: 'used', field_shift_time: 'used', btn_repeat_shift: 'used', btn_add_break: 'used', btn_notify_staff: 'used', btn_shift_notes: 'ignored', toggle_overtime: 'ignored', btn_shift_template: 'ignored', btn_shift_cost: 'left' },
    ApprovalsScreen: { btn_approve_request: 'used', btn_deny_request: 'used', btn_bulk_approve: 'used', btn_request_history: 'used', toggle_approval_required: 'ignored', btn_auto_approve: 'ignored', btn_escalate_request: 'unreached' },
    StaffScreen: { btn_add_staff: 'used', btn_set_availability: 'ignored', btn_staff_report: 'left', btn_import_staff: 'ignored', btn_staff_groups: 'unreached' },
    SettingsScreen: { toggle_notifications: 'used', btn_pay_rates: 'used', toggle_time_tracking: 'ignored', btn_labor_law_rules: 'left', btn_integration_sync: 'ignored', btn_white_label: 'new' },
  } },
]

const EMAIL = process.argv[2] ?? 'demo@featurepulse.dev'
const PASSWORD = 'demo1234'
const PEOPLE = 1200
const DAYS = 60

const ago = (days: number) => new Date(Date.now() - days * 86_400_000)
const between = (min: number, max: number) => min + Math.random() * (max - min)

/** Share of people who see it, share of those who use it, and share who used it only before the last 30 days. */
const SHARES: Record<Kind, () => { seen: number; used: number; stopped: number }> = {
  used:      () => ({ seen: between(0.3, 0.95),  used: between(0.05, 0.6), stopped: 0.02 }),
  ignored:   () => ({ seen: between(0.3, 0.95),  used: between(0, 0.008),  stopped: 0 }),
  unreached: () => ({ seen: between(0, 0.008),   used: 0,                  stopped: 0 }),
  left:      () => ({ seen: between(0.2, 0.6),   used: between(0, 0.005),  stopped: between(0.05, 0.2) }),
  new:       () => ({ seen: between(0.1, 0.3),   used: between(0, 0.1),    stopped: 0 }),
}

async function seedFeature(appId: string, screenName: string, resourceName: string, kind: Kind) {
  const id = crypto.createHash('sha256').update(`${appId}:${screenName}:${resourceName}`).digest('hex')
  const since = kind === 'new' ? 8 : DAYS
  const { seen, used, stopped } = SHARES[kind]()

  const devices = Array.from({ length: PEOPLE }, (_, i) => {
    const sees = Math.random() < seen
    const uses = sees && Math.random() < used
    const stoppedUsing = !uses && Math.random() < stopped
    if (!sees && !stoppedUsing) return null
    const lastUsed = uses ? ago(between(0, Math.min(since, 25))) : stoppedUsing ? ago(between(32, 58)) : null
    const lastSeen = sees ? ago(between(0, lastUsed && uses ? 0.1 : Math.min(since, 25))) : lastUsed!
    return { featureId: id, deviceId: `demo-${i}`, lastSeen, lastUsed }
  }).filter(d => d !== null)

  const lastInteraction = devices.reduce<Date | null>((latest, d) => d.lastUsed && (!latest || d.lastUsed > latest) ? d.lastUsed : latest, null)
  await prisma.feature.create({ data: {
    id, appId, screenName, resourceName, elementType: 'Button', firstSeen: ago(since), liveSince: ago(since), lastInteraction,
  } })
  await prisma.featureDevice.createMany({ data: devices })
  await prisma.dailyAggregate.createMany({ data: Array.from({ length: since }, (_, i) => {
    const day = since - i
    const uniqueViewers = Math.round(PEOPLE * seen * between(0.1, 0.2))
    const share = used + (day > 30 ? stopped : 0)
    const uniqueUsers = Math.min(uniqueViewers, Math.round(uniqueViewers * share * between(0.7, 1.3)))
    const impressions = Math.round(uniqueViewers * 1.6)
    const interactions = Math.round(uniqueUsers * 1.4)
    return { featureId: id, appId, date: ago(day), uniqueViewers, uniqueUsers, impressions, interactions, interactionRate: impressions ? interactions / impressions : 0 }
  }) })
}

async function main() {
  let user = await prisma.user.findUnique({ where: { email: EMAIL } })
  if (!user) {
    user = await prisma.user.create({ data: { email: EMAIL, passwordHash: await bcrypt.hash(PASSWORD, 10) } })
    console.log(`Created user ${EMAIL} / ${PASSWORD}`)
  }
  // Replace demo apps from an earlier run. A real app with the same name has no demo devices, and stays
  await prisma.app.deleteMany({ where: { userId: user.id, name: { in: APPS.map(a => a.name) }, devices: { some: { deviceId: { startsWith: 'demo-' } } } } })

  for (const { name, packageName, screens } of APPS) {
    const apiKey = 'fp_' + crypto.randomBytes(24).toString('hex')
    const { id: appId } = await prisma.app.create({ data: {
      name, packageName, apiKey, apiKeyHash: apiKey, userId: user.id, createdAt: ago(DAYS), deviceDataSince: ago(DAYS),
    } })
    await prisma.appDevice.createMany({ data: Array.from({ length: PEOPLE }, (_, i) => ({ appId, deviceId: `demo-${i}`, lastActive: ago(between(0, 25)) })) })
    for (const [screen, features] of Object.entries(screens)) {
      for (const [resource, kind] of Object.entries(features)) await seedFeature(appId, screen, resource, kind)
    }
    await classifyAllFeatures(appId)
    console.log(`✓ ${name}: ${Object.values(screens).flatMap(s => Object.keys(s)).length} features`)
  }
}

main()
  .catch(e => { console.error(e); process.exit(1) })
  .finally(() => prisma.$disconnect())
