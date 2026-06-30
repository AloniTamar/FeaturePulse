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
