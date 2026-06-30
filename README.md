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
- **Efficient event pipeline** — events buffer in a circular buffer (max 500), flushed every 30 min via WorkManager; persisted to SharedPreferences on `onTrimMemory()` so no events are lost to process death
- **AI-powered insights** — optional per-app health summaries and action bullets via Gemma (OpenRouter), available in nightly pre-computed or on-demand mode
- **Configurable thresholds** — DORMANT and DEAD day-count thresholds are adjustable per app from the portal Settings page
- **Multi-app support** — one account, multiple apps; each with its own API key, dashboard, and analytics
- **Privacy-safe** — no PII collected; events contain only element fingerprints and anonymous session IDs

---

## Screenshots & Video

> 📸 *Screenshots and demo video coming soon.*
>
> - [ ] Portal dashboard screenshot
> - [ ] Features list (DEAD features highlighted)
> - [ ] Analytics page (DAU + screen stats + AI insights)
> - [ ] Demo video: SDK integration walkthrough + portal tour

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
    implementation("com.github.TamarAloni:FeaturePulse:sdk-v1.0.0")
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
[FeaturePulse] Initialized with appId: your_app_id_here
[FeaturePulse] Scanning MainActivity — found 14 interactive elements
[FeaturePulse] Recorded TAP on btn_checkout (MainActivity)
[FeaturePulse] Buffer at 3/500 — next sync in 28 min
```

> **ProGuard / R8:** Add these rules to `proguard-rules.pro`:
> ```proguard
> -keep class com.featurepulse.FeaturePulse { *; }
> -keep class com.featurepulse.PulseConfig { *; }
> -keep class com.featurepulse.PulseConfig$Builder { *; }
> -keep class com.featurepulse.internal.model.** { *; }
> ```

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
**Auth:** JWT endpoints → `Authorization: Bearer <token>` · SDK endpoints → `X-API-Key: fp_<key>`

### Auth
| Method | Path | Description |
|--------|------|-------------|
| `POST` | `/auth/register` | Create account — returns JWT |
| `POST` | `/auth/login` | Login — returns JWT + apps list |
| `PATCH` | `/auth/me/password` | Change password |
| `DELETE` | `/auth/me` | Delete account and all data |

### Apps
| Method | Path | Description |
|--------|------|-------------|
| `GET` | `/apps` | List your apps |
| `POST` | `/apps` | Create app — returns `apiKey` (shown once) |
| `PATCH` | `/apps/:appId` | Update name, thresholds, AI settings |
| `DELETE` | `/apps/:appId` | Delete app and all data |
| `POST` | `/apps/:appId/rotate-key` | Rotate API key (old key immediately invalidated) |
| `GET` | `/apps/config?appId=` | SDK remote config (sync interval, batch size, sampling) |
| `PUT` | `/apps/:appId/config` | Update SDK config |

### Features
| Method | Path | Description |
|--------|------|-------------|
| `GET` | `/apps/:appId/features` | Paginated list — filter by `state`, sort, page |
| `GET` | `/features/:featureId` | Feature detail + `daysSinceLastUse` |
| `GET` | `/features/:featureId/timeline` | Daily interaction history (`?days=30`) |
| `PATCH` | `/features/:featureId/ignore` | Toggle ignored — `{ "ignore": true }` |
| `GET` | `/apps/:appId/export` | Export all features as CSV or JSON |

### Dashboard
| Method | Path | Description |
|--------|------|-------------|
| `GET` | `/apps/:appId/dashboard` | State counts + recent transitions |
| `GET` | `/apps/:appId/dead` | All DEAD features (indexed, <5 ms) |
| `GET` | `/apps/:appId/declining` | All DECLINING features |
| `GET` | `/apps/:appId/transitions` | Paginated state-change log |
| `GET` | `/apps/:appId/trend` | Daily avg interaction rate (`?days=30`) |

### Analytics & Insights
| Method | Path | Description |
|--------|------|-------------|
| `GET` | `/apps/:appId/analytics` | Screen breakdown, top declining, DAU trend, feature reach |
| `GET` | `/apps/:appId/insights` | AI health summary + action bullets (requires `aiInsightsEnabled`) |

### SDK
| Method | Path | Auth | Description |
|--------|------|------|-------------|
| `POST` | `/api/v1/events/batch` | API Key | Batch ingest touch events (called every 30 min by WorkManager) |
| `POST` | `/api/v1/events/discover` | API Key | Register newly discovered UI elements |
| `POST` | `/api/v1/cron/trigger` | JWT | Manually trigger the nightly classification pipeline |

---

## Architecture

```mermaid
flowchart TD
    subgraph SDK ["Android SDK"]
        direction TB
        CP["ContentProvider\n(auto-init before Application.onCreate)"]
        PROXY["Window.Callback Proxy\n(touch interception)"]
        FP["SHA256 Fingerprinting\n(screenName + resourceId)"]
        BUF["Circular Buffer\nmax 500 events"]
        WM["WorkManager\n30-min periodic flush"]
        CP --> PROXY --> FP --> BUF --> WM
    end

    subgraph BACKEND ["Backend · Node.js / Express"]
        direction TB
        ROUTER["Express Router\n+ Zod Validation"]
        SVC["Service Layer"]
        PRISMA["Prisma ORM"]
        CRON["Nightly Cron · 02:00 UTC\n(aggregate → classify → TTL)"]
        ROUTER --> SVC --> PRISMA
        CRON --> SVC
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
    participant Portal as Dashboard

    App->>SDK: User taps a UI element
    SDK->>SDK: Fingerprint + buffer the event
    SDK->>Server: Batch upload every 30 min
    Server->>Server: Nightly — classify all features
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

    DECLINING --> THRIVING : Rate recovers above 5%
    DORMANT   --> THRIVING : Rate recovers above 5%
    DEAD      --> THRIVING : Rate recovers above 5%
```

> DORMANT and DEAD day-count thresholds are configurable per app in **Settings → Classification Thresholds**.

---

## Implementation

### Android SDK

Initializes via `ContentProvider` (`FeaturePulseInitProvider`) merged at build time — the same zero-code pattern as Firebase and WorkManager. Reads `API_KEY` and `APP_ID` from `<meta-data>` entries; no Application subclass needed.

Touch interception wraps `Window.Callback` via the **Proxy pattern**. Every `dispatchTouchEvent` is fingerprinted as `SHA256(screenName + resourceName)`, falling back to `SHA256(screenName + viewClass + hierarchyPath)` for views without a resource ID.

Events buffer in an in-memory **circular buffer** (max 500). WorkManager flushes every 30 min; `onTrimMemory()` persists to SharedPreferences so no events are lost to process death.

### Backend

Node.js / Express with **Zod** validation and **Prisma ORM**. The nightly pipeline (02:00 UTC) rolls `RawEvent` → `DailyAggregate` → `WeeklyAggregate`, classifies all features in **3 DB calls per app**, writes `StateTransition` rows for changed features, and purges raw events older than 7 days.

### Web Portal

React 18, React Router v6. App context is URL-scoped (`/apps/:appId/...`). Auth is JWT; `/` and `/docs` are public.

---

## Running Locally

**Prerequisites:** Node.js 18+, PostgreSQL 14+, Android Studio (SDK/demo-app only)

```bash
# Server
cd server && cp .env.example .env   # DATABASE_URL, JWT_SECRET, PORT, CORS_ORIGIN
npx prisma migrate deploy && npm run dev   # http://localhost:3000

# Portal
cd portal && npm install && npm run dev    # http://localhost:5173

# Seed demo data
cd server && npm run seed -- your@email.com   # ShopMate Pro + FitTrack, 60 days

# Tests
cd server && npx jest --forceExit --runInBand
```

---

## DB & Server Efficiency

### Aggregation Pipeline

Raw `RawEvent` rows are never used for classification directly — they are too numerous and too short-lived. Instead, a three-level aggregation pyramid is built nightly:

```
RawEvent (raw signal, 7-day TTL)
    ↓  group by featureId + date
DailyAggregate (impressions, interactions, uniqueUsers, interactionRate — per feature per day)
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

## Entity Relationship Diagram

```mermaid
erDiagram
    User ||--o{ App : owns
    App ||--o{ Feature : has
    App ||--o{ RawEvent : receives
    App ||--o{ DailyAggregate : tracks
    App ||--o{ AppDailyStats : tracks
    App ||--|| AppInsight : generates
    Feature ||--o{ DailyAggregate : aggregates_into
    Feature ||--o{ WeeklyAggregate : summarizes_into
    Feature ||--o{ StateTransition : logs

    User {
        string id PK
        string email
        string passwordHash
        datetime createdAt
    }
    App {
        string id PK
        string userId FK
        string name
        string packageName
        string apiKey
        int dormantThresholdDays
        int deadThresholdDays
        int eventRetentionDays
        boolean aiInsightsEnabled
        string aiInsightsMode
    }
    Feature {
        string id PK
        string appId FK
        string elementType
        string resourceName
        string screenName
        string hierarchyPath
        string state
        boolean isIgnored
        datetime firstSeen
        datetime lastInteraction
    }
    RawEvent {
        string id PK
        string featureId
        string appId FK
        string eventType
        datetime timestamp
        string sessionId
        string deviceId
    }
    DailyAggregate {
        string featureId PK-FK
        string appId FK
        date date PK
        int impressions
        int interactions
        int uniqueUsers
        float interactionRate
    }
    WeeklyAggregate {
        string featureId PK-FK
        datetime weekStart PK
        float avgInteractionRate
        int totalInteractions
        int totalImpressions
        int uniqueUsers
    }
    AppDailyStats {
        string appId PK-FK
        date date PK
        int dailyActiveUsers
        int totalImpressions
        int totalInteractions
    }
    StateTransition {
        int id PK
        string featureId FK
        string oldState
        string newState
        datetime changedAt
        string reason
    }
    AppInsight {
        string appId PK-FK
        string summary
        json bullets
        datetime generatedAt
    }
```

---

## DB Schema Explained

**`RawEvent`** — every tap from the SDK, kept for 7 days only. Exists solely to feed the nightly aggregation run; never used for classification directly.

**`DailyAggregate`** — one row per feature per day (impressions, interactions, uniqueUsers, interactionRate). The classification job always reads from here, never from raw events.

**`WeeklyAggregate`** — rolls up daily rows into 7-day windows. Gives the state machine its key signal (`avgInteractionRate`) at O(features) cost instead of O(events).

**`AppDailyStats`** — DAU stored separately so it's queryable after raw events expire. One row per app per day; makes DAU trend queries instant.

**`StateTransition`** — append-only log written every time a feature's state changes. Powers the timeline view and lets you diagnose how a feature reached DEAD.

**`AppInsight`** — 1-to-1 with `App`. In `nightly` mode the AI summary is stored here at cron time so portal loads are instant; in `on_demand` mode this table is bypassed.

### Key design decisions

- **Feature ID is a content hash:** `SHA256(screenName + resourceId)` — the same button is always the same feature, no deduplication needed at ingestion.
- **`RawEvent.featureId` is a soft reference:** Events can arrive before the `Feature` row exists; a string fingerprint instead of a FK avoids a race condition.
- **Raw events vs. aggregates:** Separate daily/weekly aggregate tables preserve the time-series dimension for trend detection without retaining unbounded raw data.
- **Per-app thresholds:** DORMANT and DEAD limits live on `App` — a settings screen and a checkout button shouldn't share the same bar.

---

*University seminar project — Cellular Seminar, Year C Semester B*
