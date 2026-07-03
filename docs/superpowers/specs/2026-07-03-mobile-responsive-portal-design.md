# Mobile-Responsive Portal — Design

## Problem

The web portal (`portal/`) has essentially zero mobile responsiveness today. Across the entire `src/` tree there are only 2 responsive Tailwind classes in use (both in `LandingDocs.tsx`); every other page and component uses fixed pixel values, most set via inline `style={{ ... }}` props rather than Tailwind classes. The nav shell (`Layout.tsx`) is a non-collapsible 252px fixed sidebar inside a `height: 100vh; overflow: hidden` flex row, which breaks entirely on a phone-width viewport.

Goal: make the full portal (public marketing/docs pages, login, and the authenticated app) usable and well laid out on phone and tablet widths, with full feature parity — no functionality removed or degraded on mobile, just reflowed.

## Breakpoints

Use Tailwind's default scale, actually applied via `sm:`/`lg:` prefixes (no `tailwind.config.js` changes needed):

- **Mobile**: `< 640px` (no prefix / base styles)
- **Tablet**: `640px–1023px` (`sm:`)
- **Desktop**: `≥ 1024px` (`lg:`) — matches today's layout, unchanged

Only values that need to change across widths move to breakpoint-prefixed classes. Constants that don't change (e.g. the 14px card border radius) stay as-is.

## Navigation shell (`Layout.tsx`)

- **Desktop (≥1024px)**: unchanged — fixed 252px sidebar, current topbar, current `Sidebar`/`Topbar`/`AppSwitcher` components.
- **Tablet (640–1023px)**: sidebar collapses to an icon-only rail (~64px wide): icons only, no labels, tooltips on hover/focus for accessibility. Always visible, no drawer/toggle needed at this width.
- **Mobile (<640px)**: sidebar becomes a new `Drawer` component — hidden by default, opened via a hamburger icon added to `Topbar`, slides in as a left-edge overlay with a backdrop. Closes on: nav-item click, backdrop click, or Escape key. Contains the same content as today's sidebar (nav items, `AppSwitcher`, user info + logout, privacy policy link).
- `main`'s scroll-area padding (`26px 28px 40px` today) becomes a responsive scale, e.g. `p-4 sm:p-6 lg:px-7 lg:pt-[26px] lg:pb-10`.
- Topbar: page label/breadcrumb stay. The "Synced X min ago" pill hides on mobile (or shrinks to just the pulsing dot) to leave room for the hamburger + page title in a narrow topbar.

## Shared primitives

### `ResponsiveTable` (new component, `src/components/ResponsiveTable.tsx`)

Takes column definitions + row data (generic props, similar shape to what `FeatureTable` currently hand-rolls). Renders:
- Tablet/desktop (`sm:` and up): a real `<table>`, as today.
- Mobile (base): a stacked list of cards, one per row, each showing label/value pairs for that row's columns.

`FeatureTable` and `DeadFeaturesList` are refactored to build their column/row data and pass it to `ResponsiveTable`, rather than each hand-rolling table markup. This keeps the responsive table/card logic in exactly one place.

### Stat grids

`StatCard` grids on Dashboard/Analytics change from fixed multi-column CSS to responsive grid classes, e.g. `grid-cols-2 sm:grid-cols-3 lg:grid-cols-4`. No new component — just class changes at the grid container.

### Charts

`LineChart`, `DonutChart`, `Histogram`, `ReachBarChart`, `StackedBarChart`, `TimelineChart` already use `responsive: true, maintainAspectRatio: false` in their Chart.js config, so chart width already reflows with its container. Changes needed:
- Reduce/adjust fixed pixel `height` props on small screens where charts are currently tall relative to phone viewport height.
- Layouts that place two charts side-by-side switch to stacking vertically on mobile (flex-col on mobile, flex-row on `sm:`+).

### Modals

`AppModal` (and any future modals) switch from a fixed-width centered dialog to a full-width (with small side margins) layout on mobile, so form fields and buttons aren't cramped. Desktop/tablet behavior unchanged.

## Page-by-page scope

| Group | Pages | Treatment |
|---|---|---|
| Nav shell | `Layout.tsx` | Icon rail (tablet) / drawer (mobile), per above |
| Data-dense | `Dashboard`, `Features`, `FeatureDetail`, `Analytics`, `Transitions` | `ResponsiveTable`, responsive stat grids, stacked charts |
| Forms/settings | `Settings`, `Account`, `Apps`, `AppModal`, `Login` | Single-column stacking, full-width inputs/buttons, full-width modal on mobile |
| Public/marketing | `Landing`, `LandingDocs`, `PrivacyPolicy` | Prose reflow, responsive nav/hero sections; code blocks scroll horizontally rather than wrap/break |

Small shared components (`FilterPills`, `StateBadge`, `InsightsCard`, `StatCard`, etc.) get spot-checked for wrapping/overflow issues (e.g. adding `flex-wrap` where pill/badge rows could overflow) — expected to need only minor tweaks, not structural changes.

## Testing / verification

During implementation, each page is checked in browser dev tools at three reference widths — 375px (phone), 768px (tablet), 1440px (desktop) — for:
- No horizontal scroll (except intentionally, e.g. code blocks)
- No overlapping or clipped text
- Tap targets ≥44px
- Drawer open/close and icon-rail behavior work correctly

This is a build-time/verification activity, not a separate deliverable.

## Out of scope

- No changes to the SDK (`sdk/`), backend (`server/`), or demo app (`demo-app/`).
- No new mobile-specific features (pull-to-refresh, native app, offline mode) — purely responsive layout for the existing web portal.
- No visual redesign beyond what responsiveness requires — colors, fonts, and iconography stay as they are.
