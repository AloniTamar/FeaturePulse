<div align="center">

# FeaturePulse

**Automatically detect unused UI elements in Android apps — zero instrumentation, zero manual tagging.**

![Platform](https://img.shields.io/badge/platform-Android%205.0%2B-green)
![Min SDK](https://img.shields.io/badge/Min%20SDK-API%2021-blue)
![Backend](https://img.shields.io/badge/backend-Node.js-brightgreen)
![University](https://img.shields.io/badge/Cellular%20Seminar-Year%20C-purple)

</div>

FeaturePulse is an Android SDK that intercepts touch events at the window level, fingerprints every interactive UI element, and tracks whether users actually interact with it. Features nobody touches are automatically classified as **DEAD** — giving developers a clear, data-driven kill list with no manual tagging required.

---

## Features

- **Zero instrumentation** — wraps `Window.Callback` via the Proxy pattern; no changes to Activities, Fragments, or XML layouts
- **Automatic fingerprinting** — identifies every UI element by `SHA256(screenName + resourceId)`, with a hierarchy-path fallback for dynamic views with no resource ID
- **State machine classification** — features progress through `THRIVING → DECLINING → DORMANT → DEAD` based on real interaction data; runs nightly at 02:00 UTC
- **Efficient event pipeline** — events are sent every 30 min via WorkManager, or as soon as 500 are waiting; up to 2,000 are kept while offline, and saved to SharedPreferences when the app goes to the background
- **AI-powered insights** — optional per-app health summaries and action bullets via Gemma (OpenRouter), available in nightly pre-computed or on-demand mode
- **Configurable thresholds** — DORMANT and DEAD day-count thresholds are adjustable per app from the portal Settings page
- **Multi-app support** — one account, multiple apps; each with its own API key, dashboard, and analytics
- **Privacy-safe** — no PII collected; events contain only element fingerprints and anonymous session IDs

---

## Demo Video

![FeaturePulse launch video](docs/featurepulse-launch.gif)

[▶ Watch with sound (mp4)](docs/featurepulse-launch.mp4)

---

## Screenshots

### Dashboard
![Dashboard](docs/screenshots/dashboard.png)

### Features List
![Features](docs/screenshots/features.png)

### Feature Detail
![Feature Detail](docs/screenshots/feature-detail.png)

### Transitions
![Transitions](docs/screenshots/transitions.png)

### Analytics
![Analytics](docs/screenshots/analytics.png)

---

## Get Started

These steps connect your Android app to the **hosted FeaturePulse server** — no backend setup required.

### 1. Create an account and app

1. Go to the portal and register
2. Click **Apps → New App**, enter your app name and package name (e.g. `com.example.myapp`)
3. Copy your **API Key** (shown once, starts with `fp_`) and **App ID** — you'll need both below

### 2. Add the SDK dependency

In `settings.gradle.kts`:
```kotlin
dependencyResolutionManagement {
    repositories {
        google()
        mavenCentral()
        maven { url = uri("https://jitpack.io") }
    }
}
```

In `app/build.gradle.kts`:
```kotlin
dependencies {
    implementation("com.github.AloniTamar:FeaturePulse:sdk-v1.0.0")
}
```

### 3. Add credentials to AndroidManifest.xml

Inside the `<application>` tag — no Application subclass or `init()` call needed:
```xml
<application ...>
    <meta-data
        android:name="com.featurepulse.sdk.API_KEY"
        android:value="fp_your_api_key_here" />
    <meta-data
        android:name="com.featurepulse.sdk.APP_ID"
        android:value="your_app_id_here" />
</application>
```

### 4. Verify

Enable debug logging in a debug build:
```kotlin
FeaturePulse.setDebugMode(true)
```

Expected Logcat output:
```
Initialized with appId: your_app_id_here
Scanning MainActivity, found 14 interactive elements
Recorded TAP on btn_checkout (MainActivity), 3 buffered
Registered 14 features
```

To leave something out, call `FeaturePulse.ignore(R.id.some_view)` or `FeaturePulse.ignoreScreen("DebugActivity")`. Ignoring an activity also ignores the fragments inside it.

When a user opts out, call `FeaturePulse.disable()`. It deletes unsent data and stays off after restarts, until you call `FeaturePulse.enable()`.

**What is tracked:** views in activities, fragments, dialogs and bottom sheets, and items of popup menus. Jetpack Compose needs one more dependency, described below. Custom `PopupWindow` content and Compose popups such as `DropdownMenu` are not tracked yet. Views without a resource ID are marked as unstable in the portal, because a layout change can make them look like a new feature.

### Jetpack Compose

Add the Compose module next to the SDK. Apps without Compose don't need it. It is newer than `sdk-v1.0.0`, so until the next SDK release it is only available by building this repository.
```kotlin
implementation("com.github.AloniTamar.FeaturePulse:featurepulse-sdk-compose:<version>")
```

There is nothing to call: clickable composables are found on their own. Two modifiers make the results better:
```kotlin
Column(Modifier.featurePulseScreen("Checkout")) {          // names the screen
    Button(onClick = ::pay, Modifier.testTag("btn_pay")) { // gives the button a permanent identity
        Text("Pay")
    }
}
```

- **Tag what you care about.** An element with a `testTag` keeps its identity across launches, layout changes and R8 builds. Without a tag it is identified by its position, marked as unstable, and can look like a new feature after a layout change or in a minified build.
- **Name your screens.** Without `featurePulseScreen`, elements belong to their fragment or activity, so a single-activity app shows up as one screen.
- **Tags in lists.** Inside lazy lists, numbers in a tag are replaced with `*`, so `day_1` and `day_2` count as one feature. Don't put personal data in tags: tags are sent to the server, on-screen text is not.
- `Modifier.featurePulseIgnore()` leaves out an element and everything inside it.

> **ProGuard / R8:** Add these rules to `proguard-rules.pro`:
> ```proguard
> -keep class com.featurepulse.FeaturePulse { *; }
> -keep class com.featurepulse.PulseConfig { *; }
> -keep class com.featurepulse.PulseConfig$Builder { *; }
> -keep class com.featurepulse.internal.model.** { *; }
> ```

> **Server URL:** By default the SDK talks to the shared hosted backend at `https://featurepulse-production-d81d.up.railway.app`. To point at your own deployment, initialize explicitly with `FeaturePulse.init(this, PulseConfig.Builder().setServerUrl(...).build())` instead of the manifest-only auto-init path.

---

## How to Use

### Create and manage apps

Go to **Apps** to see all your apps. Click **New App** to add one. Each app gets its own API key and dashboard. The API key is shown once at creation — copy it before leaving the page. You can rotate it later from **Settings** if needed.

### Read the Dashboard

The Dashboard shows:
- Feature counts by state (THRIVING / DECLINING / DORMANT / DEAD)
- The 10 most recent state transitions
- A daily interaction-rate trend chart

Click **Run Cron Now** to trigger classification immediately without waiting for the 02:00 UTC run.

### Work with the Features list

The Features page lists every discovered UI element with its current state, interaction rate, and last-seen date. Use the state filter to focus on DEAD or DECLINING features. Click any feature to see its full state-change timeline.

Mark a feature as **Ignored** to exclude it from future classification — useful for system UI or intentionally low-traffic elements. Export the full list as CSV or JSON from the toolbar.

### Analytics page

Shows aggregated metrics across your app:
- **DAU trend** — daily active users over the last 30 days
- **Per-screen stats** — impressions and interaction rate grouped by screen name
- **Declining features** — early warnings before they go DORMANT
- **Feature reach** — what % of DAU interacted with each feature

### AI Insights

If AI Insights is enabled for your app, the Analytics page shows a natural-language health summary and action bullets. Enable it in **Settings → AI Insights**. Two modes:
- **Nightly** — pre-computed during the cron run, instant load, no latency
- **On-demand** — generated fresh on each page visit (always current, higher latency)

### Settings

Configure per-app:
- **DORMANT threshold** — days of sub-1% interaction rate before DORMANT (default: 14)
- **DEAD threshold** — days of zero interactions before DEAD (default: 30)
- **Data retention** — how many days of raw events to keep (default: 7)
- **AI Insights** — enable/disable and choose nightly vs. on-demand mode

---

## API Reference

**Base URL:** `https://featurepulse-production-d81d.up.railway.app/api/v1`

Full request/response documentation with expandable examples: [SDK Docs →](https://featurepulse-production-d81d.up.railway.app/docs#api-reference)

### Auth
- `POST /auth/register`
- `POST /auth/login`
- `PATCH /auth/me/password` · JWT
- `DELETE /auth/me` · JWT

### Apps
- `GET /apps` · JWT
- `POST /apps` · JWT
- `PATCH /apps/:appId` · JWT
- `DELETE /apps/:appId` · JWT
- `POST /apps/:appId/rotate-key` · JWT
- `GET /apps/config?appId=<id>`
- `PUT /apps/:appId/config` · JWT

### Features
- `GET /apps/:appId/features` · JWT
- `GET /features/:featureId` · JWT
- `GET /features/:featureId/timeline` · JWT
- `PATCH /features/:featureId/ignore` · JWT
- `GET /apps/:appId/export` · JWT

### Dashboard
- `GET /apps/:appId/dashboard` · JWT
- `GET /apps/:appId/dead` · JWT
- `GET /apps/:appId/declining` · JWT
- `GET /apps/:appId/transitions` · JWT
- `GET /apps/:appId/trend` · JWT

### Analytics & Insights
- `GET /apps/:appId/analytics` · JWT
- `GET /apps/:appId/insights` · JWT

### SDK
- `POST /events/batch` · API Key
- `POST /events/discover` · API Key

### Cron
- `POST /cron/trigger` · JWT — manual trigger from the portal's "Run Cron Now" button
- `POST /cron/nightly` · Bearer `CRON_SECRET` — external trigger called by `.github/workflows/nightly-cron.yml` at 02:00 UTC

Both cron endpoints call the same `runNightlyAggregation()`; triggering one has no effect on the other's schedule or logs.

---

## Architecture

```mermaid
flowchart TD
    subgraph SDK ["Android SDK"]
        direction TB
        CP["ContentProvider\n(auto-init before Application.onCreate)"]
        PROXY["Window.Callback Proxy\n(touch interception)"]
        FP["SHA256 Fingerprinting\n(screenName + resourceId)"]
        BUF["Event Buffer\nsent at 500 events"]
        WM["WorkManager\n30-min periodic flush"]
        CP --> PROXY --> FP --> BUF --> WM
    end

    subgraph GITHUB ["GitHub Actions (external)"]
        direction TB
        SCHED["nightly-cron.yml\ncron: 0 2 * * * (02:00 UTC)"]
    end

    subgraph BACKEND ["Backend · Node.js / Express"]
        direction TB
        ROUTER["Express Router\n+ Zod Validation"]
        SVC["Service Layer\n(runNightlyAggregation)"]
        PRISMA["Prisma ORM"]
        ROUTER --> SVC --> PRISMA
    end

    subgraph DB ["PostgreSQL"]
        direction TB
        RAW["RawEvent\n7-day TTL"]
        AGG["DailyAggregate\nWeeklyAggregate"]
        STATE["Feature · StateTransition"]
    end

    subgraph PORTAL ["Web Portal · React 18 + Vite"]
        DASH["Dashboard"]
        FEAT["Features"]
        ANA["Analytics + AI Insights"]
    end

    WM -->|"POST /api/v1/events/batch\nHTTPS · API Key"| ROUTER
    SCHED -->|"POST /api/v1/cron/nightly\nBearer CRON_SECRET"| ROUTER
    PORTAL -->|"REST · JWT\nHTTPS"| ROUTER
    PRISMA --> DB
```

---

## Event Flow

```mermaid
sequenceDiagram
    participant App as 📱 Your App
    participant SDK as FeaturePulse SDK
    participant Server as Backend
    participant GHA as GitHub Actions
    participant Portal as Dashboard

    App->>SDK: User taps a UI element
    SDK->>SDK: Fingerprint + buffer the event
    SDK->>Server: Batch upload every 30 min
    GHA->>Server: POST /cron/nightly (02:00 UTC, Bearer CRON_SECRET)
    Server->>Server: Classify all features
    Portal->>Server: Request feature health
    Server-->>Portal: Here are your DEAD features
```

---

## Feature State Machine

```mermaid
stateDiagram-v2
    [*] --> THRIVING : Feature first discovered

    THRIVING --> DECLINING : Interaction rate dropped >20% week-over-week
    DECLINING --> DORMANT  : Rate below 1% for 14+ consecutive days
    DORMANT   --> DEAD     : Zero interactions for 30+ consecutive days

    DECLINING --> THRIVING : No longer matches DEAD, DORMANT, or DECLINING
    DORMANT   --> THRIVING : No longer matches DEAD, DORMANT, or DECLINING
    DEAD      --> THRIVING : No longer matches DEAD, DORMANT, or DECLINING
```

> THRIVING is a fallthrough state, not a rate threshold. `determineState()` checks DEAD, then DORMANT, then DECLINING in order; anything that matches none of them is THRIVING. There is no fixed "recovery rate" — a feature can return to THRIVING from DEAD the moment it gets any interaction, as long as the last DORMANT-window weeks aren't all below 1% and the week-over-week change isn't a >20% drop.
>
> DORMANT and DEAD day-count thresholds are configurable per app in **Settings → Classification Thresholds**.

---

## Implementation

### Android SDK

The SDK initializes via a `ContentProvider` (`FeaturePulseInitProvider`) declared in the SDK's own `AndroidManifest.xml`. Android merges library manifests at build time, so the provider runs automatically before `Application.onCreate()` — the same pattern used by Firebase and WorkManager. It reads `API_KEY` and `APP_ID` from the host app's `<meta-data>` entries and calls `FeaturePulse.init()` with no host-app code changes required.

Touch interception uses the **Proxy pattern** on `Window.Callback`. When an Activity resumes, the SDK wraps its window callback; every `dispatchTouchEvent` is intercepted, the touched view is identified, and its fingerprint is computed as `SHA256(screenName + resourceName)` (falling back to `SHA256(screenName + viewClass + hierarchyPath)` for views without resource IDs).

Events are held in memory and sent by `WorkManager` every 30 minutes, or as soon as `batchSize` events (500 by default) are waiting. Up to 2,000 events are kept while sending fails, and then the oldest are dropped. On `onTrimMemory()` they are saved to SharedPreferences. Events recorded after that are lost if the process is killed.

### Backend

The server is Node.js with Express. Incoming requests pass through **Zod** schema validation before reaching the service layer. Data access is via **Prisma ORM** against PostgreSQL.

The **aggregation pipeline** runs nightly at 02:00 UTC:
1. Group `RawEvent` rows into `DailyAggregate` (impressions, interactions, uniqueViewers and uniqueUsers per feature per day). Days within the last week that still have raw events are recomputed, so events that arrive late are counted on the day they happened
2. Roll up `DailyAggregate` rows into `WeeklyAggregate` (avg interaction rate per feature per week)
3. Classify all features for an app using `WeeklyAggregate` — **3 DB calls for the entire app** regardless of feature count
4. Write `StateTransition` rows for any features whose state changed
5. Delete `RawEvent` rows older than 7 days (TTL enforcement)

### Web Portal

React 18 with React Router v6. App context lives in the URL (`/apps/:appId/...`) — no app ID in localStorage. Auth is JWT. The landing page (`/`) and docs (`/docs`) are public; all other routes require a valid token.

### Running Locally

**Prerequisites:** Node.js 18+, PostgreSQL 14+, Android Studio (SDK/demo-app only)

#### Server

```bash
cd server
cp .env.example .env       # fill in DATABASE_URL, JWT_SECRET, PORT, CORS_ORIGIN
                           # optionally add OPENROUTER_API_KEY for AI Insights
npx prisma migrate deploy
npm run dev                # http://localhost:3000
```

#### Portal

```bash
cd portal
npm install
npm run dev                # http://localhost:5173
```

#### Demo app against your local server

```bash
./gradlew :demo-app:installDebug -PFP_SERVER_URL=http://10.0.2.2:3000 -PFP_API_KEY=fp_... -PFP_APP_ID=...
```

`10.0.2.2` is your computer as seen from the emulator. For a phone connected by USB, run `adb reverse tcp:3000 tcp:3000` and use `http://localhost:3000`.

#### Seed demo data

```bash
cd server
npm run seed -- your@email.com   # creates ShopMate Pro + FitTrack with 60 days of data
```

#### Tests

```bash
cd server && npx jest --forceExit --runInBand
```

---

## DB & Server Efficiency

### Aggregation Pipeline

Raw `RawEvent` rows are never used for classification directly — they are too numerous and too short-lived. Instead, a three-level aggregation pyramid is built nightly:

```
RawEvent (raw signal, 7-day TTL)
    ↓  group by featureId + date
DailyAggregate (impressions, interactions, uniqueViewers, uniqueUsers, interactionRate — per feature per day)
    ↓  group by featureId + week
WeeklyAggregate (avgInteractionRate, totalInteractions — per feature per 7-day window)
    ↓  read once per app
Classification (3 DB calls for the entire app, regardless of feature count)
```

Classifying an app with 10,000 features costs the same as classifying one with 10. The classification job reads all `WeeklyAggregate` rows for an app in a single query, runs the state machine in memory, and writes back only the `StateTransition` rows for features that actually changed.

### Index Strategy

| Index | Table | Purpose |
|-------|-------|---------|
| `(appId, state)` | `Feature` | Dead / declining feature list — target <5 ms |
| `(appId, date)` | `DailyAggregate` | Daily trend queries by app |
| `(featureId, weekStart)` | `WeeklyAggregate` | Per-feature week lookup during classification |
| `(appId, date)` | `AppDailyStats` | DAU trend queries |
| `(featureId, changedAt)` | `StateTransition` | Transition history, newest first |
| `(featureId, timestamp)` | `RawEvent` | Aggregation scan during nightly run |

### Raw Event TTL

`RawEvent` rows are deleted after `eventRetentionDays` (default 7) by the nightly cron. This keeps the table small — only the rolling week's raw data — while the aggregate tables retain the full history. Once aggregated, raw events serve no further purpose.

### AI Insight Caching

In `nightly` mode, `AppInsight` is pre-computed during the cron run and stored in PostgreSQL. Portal loads are instant — no OpenRouter call at request time. In `on_demand` mode, the insight is generated fresh on each Analytics page visit (higher latency, always current). The `AppInsight` table is a 1-to-1 with `App` — one row, overwritten each nightly run.

---

## DB Schema Explained

### Why these tables?

**`RawEvent`** is the raw signal — every tap captured by the SDK. It's short-lived (`eventRetentionDays`, default 7 days) because raw events are never used for classification directly; they exist only to feed the next aggregation run. Keeping them longer would grow the table unboundedly with no benefit.

**`DailyAggregate`** collapses raw events into one row per feature per day: how many times the feature was visible (impressions), how many times it was tapped (interactions), how many unique users saw it (uniqueViewers) and used it (uniqueUsers), and the resulting interaction rate. This is the first compression step. The classification job never touches `RawEvent` — it always reads from pre-computed aggregates.

**`WeeklyAggregate`** rolls up the daily rows into 7-day windows with the key signal the state machine reads: `avgInteractionRate`. Computing this once per night rather than on every query makes feature list loads and classification runs both O(features) instead of O(events).

**`AppDailyStats`** stores DAU separately from feature aggregates. Without it, computing "how many unique users were active today" would require scanning `RawEvent` grouped by `sessionId` — expensive and impossible after the TTL window closes. One row per app per day makes DAU queries instant and retains the metric indefinitely.

**`StateTransition`** is an append-only audit log. When classification changes a feature's state, a `StateTransition` row is written rather than simply overwriting `Feature.state`. This preserves the full history — enabling the timeline view in the portal and making it possible to diagnose why a feature reached DEAD.

**`AppInsight`** is a 1-to-1 with `App`. In `nightly` mode the AI summary is computed during the cron run (cost amortized at off-peak time) and stored here; the portal reads a cached row rather than making a real-time LLM call. In `on_demand` mode this table is bypassed.

### Key design decisions

- **Separation of raw events and aggregates:** A single running counter per feature would lose the time-series data needed for trend detection. Separate `DailyAggregate` rows preserve the temporal dimension while keeping the table small relative to raw events.
- **Feature ID is a content hash:** `Feature.id` is `SHA256(screenName + resourceId)` — the fingerprint. This means the same button is always the same feature regardless of when it was first seen or which session reported it. No deduplication step needed at ingestion time.
- **`RawEvent.featureId` is a soft reference:** Events can arrive before the `Feature` row is created (if the SDK sends a batch before the discover call completes). Using a string fingerprint instead of a foreign key avoids a race condition at ingestion.
- **Thresholds stored on `App`:** DORMANT and DEAD thresholds are per-app rather than global, because a settings screen and a checkout button should not share the same threshold. A settings screen that's tapped once a month may be healthy; a checkout button with the same rate is alarming.

---

*University seminar project — Cellular Seminar, Year C Semester B*
