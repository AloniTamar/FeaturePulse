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
