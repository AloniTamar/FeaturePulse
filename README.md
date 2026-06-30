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
    participant App as Android App
    participant SDK as FeaturePulse SDK
    participant WM as WorkManager
    participant API as Backend API
    participant DB as PostgreSQL
    participant Portal as Web Portal

    App->>SDK: User taps UI element
    SDK->>SDK: Intercept via Window.Callback proxy
    SDK->>SDK: Fingerprint: SHA256(screenName + resourceId)
    SDK->>SDK: Push to circular buffer

    Note over SDK,WM: Every 30 minutes
    WM->>API: POST /api/v1/events/batch (API Key)
    API->>API: Zod schema validation
    API->>DB: Insert RawEvents (batch)
    API-->>WM: 202 Accepted

    Note over API,DB: Nightly at 02:00 UTC
    API->>DB: Aggregate RawEvents → DailyAggregate
    API->>DB: Aggregate DailyAggregate → WeeklyAggregate
    API->>DB: Classify all features (3 DB calls per app)
    API->>DB: Write StateTransitions for changed features
    API->>DB: Delete RawEvents older than 7 days

    Portal->>API: GET /api/v1/apps/:appId/dashboard (JWT)
    API->>DB: Query features + recent transitions
    API-->>Portal: Feature health data
```

---

## Implementation

### Android SDK

The SDK initializes via a `ContentProvider` (`FeaturePulseInitProvider`) declared in the SDK's own `AndroidManifest.xml`. Android merges library manifests at build time, so the provider runs automatically before `Application.onCreate()` — the same pattern used by Firebase and WorkManager. It reads `API_KEY` and `APP_ID` from the host app's `<meta-data>` entries and calls `FeaturePulse.init()` with no host-app code changes required.

Touch interception uses the **Proxy pattern** on `Window.Callback`. When an Activity resumes, the SDK wraps its window callback; every `dispatchTouchEvent` is intercepted, the touched view is identified, and its fingerprint is computed as `SHA256(screenName + resourceName)` (falling back to `SHA256(screenName + viewClass + hierarchyPath)` for views without resource IDs).

Events are stored in an in-memory **circular buffer** (max 500 entries). `WorkManager` schedules a periodic flush every 30 minutes. On `onTrimMemory()`, the buffer is serialized to SharedPreferences so no events are lost to process death.

### Backend

The server is Node.js with Express. Incoming requests pass through **Zod** schema validation before reaching the service layer. Data access is via **Prisma ORM** against PostgreSQL.

The **aggregation pipeline** runs nightly at 02:00 UTC:
1. Group `RawEvent` rows into `DailyAggregate` (impressions + interactions + uniqueUsers per feature per day)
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

**Auth:**
- JWT endpoints: `Authorization: Bearer <token>`
- SDK endpoints: `X-API-Key: fp_<key>`

---

### Auth

#### `POST /auth/register`
Creates a new user account. No app is created automatically.

**Request:**
```json
{ "email": "user@example.com", "password": "secret123" }
```
**Response `201`:**
```json
{ "token": "<jwt>" }
```
**Errors:** `400` email already registered · `422` validation error

---

#### `POST /auth/login`
**Request:**
```json
{ "email": "user@example.com", "password": "secret123" }
```
**Response `200`:**
```json
{
  "token": "<jwt>",
  "apps": [{ "id": "...", "name": "My App", "apiKey": "fp_..." }]
}
```
**Errors:** `401` invalid credentials

---

#### `PATCH /auth/me/password` · JWT
**Request:**
```json
{ "currentPassword": "old", "newPassword": "new123" }
```
**Response `200`:** `{ "message": "Password updated" }`
**Errors:** `401` wrong current password

---

#### `DELETE /auth/me` · JWT
Deletes account and cascades all apps, features, events, and aggregates.

**Response `204`:** no body

---

### Apps

#### `GET /apps` · JWT
**Response `200`:**
```json
[
  {
    "id": "clx...",
    "name": "My App",
    "packageName": "com.example.myapp",
    "apiKey": "fp_...",
    "dormantThresholdDays": 14,
    "deadThresholdDays": 30,
    "eventRetentionDays": 7,
    "aiInsightsEnabled": false,
    "aiInsightsMode": "nightly"
  }
]
```

---

#### `POST /apps` · JWT
**Request:**
```json
{ "name": "My App", "packageName": "com.example.myapp" }
```
**Response `201`:**
```json
{ "id": "clx...", "name": "My App", "apiKey": "fp_abc123..." }
```
> `apiKey` is returned only on creation — it cannot be retrieved again.

**Errors:** `400` missing name

---

#### `PATCH /apps/:appId` · JWT
All fields optional.

**Request:**
```json
{
  "name": "New Name",
  "dormantThresholdDays": 21,
  "deadThresholdDays": 45,
  "eventRetentionDays": 14,
  "aiInsightsEnabled": true,
  "aiInsightsMode": "on_demand"
}
```
**Response `200`:** updated App object
**Errors:** `403` not owner · `404` not found

---

#### `DELETE /apps/:appId` · JWT
**Response `204`:** no body
**Errors:** `403` not owner

---

#### `POST /apps/:appId/rotate-key` · JWT
Rotates the API key. Old key is immediately invalidated.

**Response `200`:** `{ "apiKey": "fp_newkey..." }`

---

#### `GET /apps/config?appId=<id>` · None
SDK polls this for remote config.

**Response `200`:**
```json
{
  "enabled": true,
  "syncIntervalMs": 1800000,
  "batchSize": 500,
  "minImpressionMs": 1000,
  "excludeScreens": [],
  "samplingRate": 1.0,
  "sdkMinVersion": "1.0.0"
}
```

---

#### `PUT /apps/:appId/config` · JWT
**Request:**
```json
{ "syncIntervalMinutes": 15, "samplingRate": 0.5 }
```
**Response `200`:** updated config object

---

### Features

#### `GET /apps/:appId/features` · JWT
Paginated feature list.

**Query params:** `state` (THRIVING|DECLINING|DORMANT|DEAD) · `sort` (lastInteraction|interactionRate) · `page` · `limit`

**Response `200`:**
```json
{
  "data": [
    {
      "id": "...",
      "screenName": "MainActivity",
      "resourceName": "btn_checkout",
      "elementType": "Button",
      "state": "DEAD",
      "isIgnored": false,
      "firstSeen": "2026-05-01T00:00:00Z",
      "lastInteraction": null,
      "daysSinceLastUse": null
    }
  ],
  "pagination": { "page": 1, "limit": 20, "total": 42 }
}
```

---

#### `GET /features/:featureId` · JWT
Feature detail with latest aggregate stats.

**Response `200`:** Feature object + `{ "daysSinceLastUse": 12 }` (`null` if never interacted)

---

#### `GET /features/:featureId/timeline` · JWT
Daily interaction history (DailyAggregate rows). Accepts `?days=30` (default 30).

**Response `200`:**
```json
[
  {
    "featureId": "sha256...",
    "date": "2026-06-29T00:00:00.000Z",
    "impressions": 340,
    "interactions": 12,
    "uniqueUsers": 9,
    "interactionRate": 0.035
  }
]
```

---

#### `PATCH /features/:featureId/ignore` · JWT
Toggles the `isIgnored` flag.

**Request:** `{ "ignore": true }`
**Response `200`:** `{ "id": "...", "isIgnored": true }`

---

#### `GET /apps/:appId/export` · JWT
**Query params:** `format` (csv|json)

**Response `200`:** CSV file or JSON array with appropriate `Content-Type`

---

### Dashboard

#### `GET /apps/:appId/dashboard` · JWT
**Response `200`:**
```json
{
  "counts": { "TOTAL": 22, "THRIVING": 12, "DECLINING": 3, "DORMANT": 5, "DEAD": 2 },
  "recentTransitions": [
    { "featureId": "...", "resourceName": "btn_share", "oldState": "DORMANT", "newState": "DEAD", "changedAt": "2026-06-30T02:00:00Z" }
  ]
}
```

---

#### `GET /apps/:appId/dead` · JWT
All DEAD features. Uses `(appId, state)` index — target <5 ms.

**Response `200`:** array of Feature objects

---

#### `GET /apps/:appId/declining` · JWT
**Response `200`:** array of Feature objects

---

#### `GET /apps/:appId/transitions` · JWT
Paginated state transition log.

**Query params:** `page` · `limit`

**Response `200`:** `{ "data": [...], "pagination": { "page": N, "limit": N, "total": N } }`

---

#### `GET /apps/:appId/trend` · JWT
**Query params:** `days` (default 30)

**Response `200`:**
```json
[{ "date": "2026-06-29", "avgInteractionRate": 0.047 }]
```

---

### Analytics & Insights

#### `GET /apps/:appId/analytics` · JWT
**Response `200`:**
```json
{
  "screenBreakdown": [
    { "screenName": "MainActivity", "total": 22, "thriving": 18, "declining": 2, "dormant": 1, "dead": 1, "healthPct": 82 }
  ],
  "topDeclining": [
    { "id": "...", "resourceName": "btn_share", "screenName": "MainActivity", "state": "DECLINING", "wowChangePct": 35, "lastInteraction": "2026-06-30T12:00:00Z" }
  ],
  "rateHistogram": [
    { "bucket": "0-10%", "count": 5 },
    { "bucket": "10-30%", "count": 8 },
    { "bucket": "30-60%", "count": 6 },
    { "bucket": "60-100%", "count": 3 }
  ],
  "featureReach": [
    { "featureId": "...", "resourceName": "btn_checkout", "screenName": "MainActivity", "reachPct": 34 }
  ],
  "dauTrend": [{ "date": "2026-06-29", "dailyActiveUsers": 1240 }]
}
```

---

#### `GET /apps/:appId/insights` · JWT
Returns AI-generated health summary. Requires `aiInsightsEnabled: true`.

**Response `200`:**
```json
{
  "summary": "Your app's engagement dropped 18% this week...",
  "bullets": ["Remove btn_share — 0 interactions in 45 days", "..."],
  "generatedAt": "2026-06-30T02:00:00Z"
}
```
**Errors:** `404` AI Insights not enabled · `503` OpenRouter unavailable

---

### SDK Endpoints

#### `POST /api/v1/events/batch` · API Key
SDK batch ingestion. Called by WorkManager every 30 min.

**Request:**
```json
{
  "appId": "clx...",
  "events": [
    {
      "eventId": "550e8400-e29b-41d4-a716-446655440000",
      "featureId": "sha256...",
      "eventType": "TAP",
      "timestamp": 1751284500000,
      "sessionId": "sess_abc"
    }
  ]
}
```
> `timestamp` is unix milliseconds (integer), not an ISO string.

**Response `200`:** `{ "accepted": 47, "rejected": 0, "errors": [], "quotaExceeded": false }`
**Errors:** `401` invalid API key · `422` schema validation failure · `429` rate limit exceeded

---

#### `POST /api/v1/events/discover` · API Key
Registers newly discovered UI elements.

**Request:**
```json
{
  "features": [
    {
      "featureId": "sha256...",
      "screenName": "MainActivity",
      "resourceName": "btn_checkout",
      "elementType": "Button",
      "hierarchyPath": "root/frame/btn_checkout"
    }
  ]
}
```
**Response `200`:** `{ "registered": 3, "errors": [] }`

---

### Cron

#### `POST /api/v1/cron/trigger` · JWT
Manually triggers the full nightly classification pipeline.

**Response `200`:**
```json
{ "ok": true, "message": "Aggregation complete" }
```
**Errors:** `401` JWT required

---

## DB Schema Explained

### Why these tables?

**`RawEvent`** is the raw signal — every tap captured by the SDK. It's short-lived (`eventRetentionDays`, default 7 days) because raw events are never used for classification directly; they exist only to feed the next aggregation run. Keeping them longer would grow the table unboundedly with no benefit.

**`DailyAggregate`** collapses raw events into one row per feature per day: how many times the feature was visible (impressions), how many times it was tapped (interactions), how many unique users interacted (uniqueUsers), and the resulting interaction rate. This is the first compression step. The classification job never touches `RawEvent` — it always reads from pre-computed aggregates.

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
