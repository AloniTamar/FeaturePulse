<div align="center">

# FeaturePulse

**See which features of your Android app you can remove, and why.**

![Platform](https://img.shields.io/badge/platform-Android%205.0%2B-green)
![Min SDK](https://img.shields.io/badge/Min%20SDK-API%2021-blue)
![Backend](https://img.shields.io/badge/backend-Node.js-brightgreen)
![University](https://img.shields.io/badge/Cellular%20Seminar-Year%20C-purple)

</div>

FeaturePulse is an Android SDK that intercepts touch events at the window level, fingerprints every interactive UI element, and counts how many people see it and how many use it. Every feature gets a reason, such as *seen but ignored* or *not reached*, and the ones that could go are listed with the numbers behind them.

---

## Features

- **Zero instrumentation** — wraps `Window.Callback` via the Proxy pattern; no changes to Activities, Fragments, or XML layouts
- **Automatic fingerprinting** — identifies every UI element by `SHA256(screenName + resourceId)`, with a hierarchy-path fallback for dynamic views with no resource ID
- **Reasons, not scores** — each feature is *not reached*, *seen but ignored*, *abandoned*, *in use*, *essential* or *not enough data*, checked nightly at 02:00 UTC
- **Decisions that stick** — remove, keep or check again; a decided feature is not suggested again
- **Debug builds don't count** — they report which elements exist, but developers are not counted as users
- **Efficient event pipeline** — events are sent every 30 min via WorkManager, or as soon as 500 are waiting; up to 2,000 are kept while offline, and saved to SharedPreferences when the app goes to the background
- **AI-powered insights** — optional per-app summaries and action bullets via Gemma (OpenRouter), available in nightly pre-computed or on-demand mode
- **Configurable thresholds** — the number of days, the number of people and both percentages are set per app
- **Multi-app support** — one account, multiple apps; each with its own API key, dashboard, and analytics
- **Privacy-safe** — no PII collected; events contain only element fingerprints and anonymous session IDs

---

## Demo Video

![FeaturePulse launch video](docs/featurepulse-launch.gif)

[▶ Watch with sound (mp4)](docs/featurepulse-launch.mp4)

---

## What it looks like

![Removal candidates](docs/screenshots/removal.png)

---

## Quick Start

You need [Docker](https://docs.docker.com/get-docker/), and for the demo app [Android Studio](https://developer.android.com/studio) with an emulator.

### 1. Start FeaturePulse

```bash
git clone https://github.com/AloniTamar/FeaturePulse.git
cd FeaturePulse
docker compose up
```

Open **http://localhost:8080** and register. The account exists only on your computer.

To look around with invented data first, run `docker compose exec server node dist/seed.js you@example.com` with the email you registered. It adds six demo apps to your account.

### 2. Run the demo app

In the portal, open **Apps → New App** and create one with the package name `com.featurepulse.demo`. Then start an emulator and install the demo app with the API key and App ID you got (JDK 17, included in Android Studio):

```bash
./gradlew :demo-app:installDebug -PFP_API_KEY=fp_... -PFP_APP_ID=...
```

Open **TaskFlow** on the emulator. Its buttons appear under **Features** within seconds. Reasons need more: by default 30 days and 100 people, both adjustable in **Settings**.

On a phone connected by USB, run `adb reverse tcp:8080 tcp:8080` and add `-PFP_SERVER_URL=http://localhost:8080`.

### 3. Connect your own app

Continue with [Add the SDK to your app](#add-the-sdk-to-your-app).

---

## Add the SDK to your app

### 1. Add the dependency

> **The published `sdk-v1.0.0` is outdated.** It never tells the server which elements your app has, so the portal stays empty. Until the next release, build the SDK from this repository.

```bash
./gradlew :sdk:publishToMavenLocal :sdk-compose:publishToMavenLocal
```

In your `settings.gradle.kts`:
```kotlin
dependencyResolutionManagement {
    repositories {
        google()
        mavenCentral()
        mavenLocal()
    }
}
```

In `app/build.gradle.kts`:
```kotlin
dependencies {
    implementation("com.github.AloniTamar:featurepulse-sdk:1.0.0")
}
```

### 2. Add your keys to AndroidManifest.xml

Inside the `<application>` tag — no Application subclass or `init()` call needed:
```xml
<application ...>
    <meta-data
        android:name="com.featurepulse.sdk.API_KEY"
        android:value="fp_your_api_key_here" />
    <meta-data
        android:name="com.featurepulse.sdk.APP_ID"
        android:value="your_app_id_here" />
    <meta-data
        android:name="com.featurepulse.sdk.SERVER_URL"
        android:value="https://featurepulse.example.com" />
</application>
```

`SERVER_URL` is required: it is the address of your server, as phones see it. Without it the SDK does not start and logs an error. Android blocks plain `http://` addresses, so for a server on your own computer allow it in debug builds, as the demo app does in [`demo-app/src/debug`](demo-app/src/debug).

### 3. Verify

Enable debug logging in a debug build:
```kotlin
FeaturePulse.setDebugMode(true)
```

Expected Logcat output in a release build:
```
Initialized with appId: your_app_id_here
Scanning MainActivity, found 14 interactive elements
Recorded TAP on btn_checkout (MainActivity), 3 buffered
Registered 14 features
```

To leave something out, call `FeaturePulse.ignore(R.id.some_view)` or `FeaturePulse.ignoreScreen("DebugActivity")`. Ignoring an activity also ignores the fragments inside it.

**Debug builds** only register which elements exist, and log `Saw TAP on btn_checkout (MainActivity), not counted in a debug build`. Opening your screens in a debug build is also how the server learns about elements that no user has reached yet. To try the whole flow from a debug build, use `setCountDebugEvents(true)`, or `<meta-data android:name="com.featurepulse.sdk.COUNT_DEBUG_EVENTS" android:value="true" />`.

When a user opts out, call `FeaturePulse.disable()`. It deletes unsent data and stays off after restarts, until you call `FeaturePulse.enable()`.

**What is tracked:** views in activities, fragments, dialogs and bottom sheets, and items of popup menus. Jetpack Compose needs one more dependency, described below. Custom `PopupWindow` content and Compose popups such as `DropdownMenu` are not tracked yet. Views without a resource ID are marked as unstable in the portal, because a layout change can make them look like a new feature.

### Jetpack Compose

Add the Compose module next to the SDK. Apps without Compose don't need it.
```kotlin
implementation("com.github.AloniTamar:featurepulse-sdk-compose:1.0.0")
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

R8 needs no extra rules. The SDK brings its own.

---

## How to Use

### Create and manage apps

Go to **Apps** to see all your apps. Click **New App** to add one. Each app gets its own API key and dashboard. You can find the key and replace it in **Settings**.

### See what can be removed

The **Removal** page has one card per candidate: how many people saw it, how many used it, the reason, and how sure FeaturePulse is. Warnings say what to check first, for example that an element has no stable ID.

Decide on each one:
- **Remove**: approved for removal. Nothing changes in your app. If people start using it again, the page says so.
- **Keep**: not suggested again.
- **Check again**: comes back after another look-back period.
- **Essential**: rarely used on purpose, such as account recovery. Never suggested.

Features are checked at 02:00 UTC. **Check now** does it right away.

### How a feature gets its reason

Everything is counted in different people over the look-back period (30 days by default), not in taps. The first rule that fits wins:

| Reason | When |
|---|---|
| Essential | Your team marked it |
| Not enough data | Watched for less than the period, or fewer than 100 people used the app |
| Abandoned | At least 80% of the people who used it have not used it in this period though they still use the app, and fewer than 1% of the active people use it now |
| Not reached | Fewer than 1% of the active people saw it |
| In use | At least 1% of the people who saw it used it |
| Not enough data | Fewer than 100 people saw it |
| Seen but ignored | Everything else |

*Abandoned* also needs enough people who stopped: a tenth of the required people, and at least 1% of the active ones.

Confidence is **high** when ten times the required people back the answer (for *abandoned*, the required number of people who stopped), otherwise **medium**. It is **low** when the element has no resource ID or test tag, when only debug builds have reported it, or when no device has reported it during the period.

### Features list and transitions

**Features** lists every element with its reason. Click one to see people per day. **Ignore** leaves an element out entirely, which suits system UI. **Transitions** is the log of reason changes. Both export to CSV.

### Let a coding agent remove it

FeaturePulse has an MCP server at `/mcp`. In **Settings → Coding agents**, create a token and run the command it shows, for example:

```bash
claude mcp add --transport http featurepulse https://your-server/mcp --header "Authorization: Bearer fpa_..."
```

| Tool | What it does |
|---|---|
| `list_removal_candidates` | What the team approved for removal, or what is still undecided |
| `get_evidence` | People, reason, confidence and warnings for one feature, and how to find it in the code |
| `get_decision` | The team's decision, and whether the removal may go ahead right now |
| `mark_removed` | Records that an approved removal is done. The only tool that changes anything |

A token opens one app. It is stored only as a hash, and you can revoke it. The SDK's API key does not work here, because anyone can read it from your APK.

The [`remove-feature`](skills/remove-feature/SKILL.md) skill takes one approved feature, removes it with everything only it used, and opens a pull request with the evidence. Copy the folder into `.claude/skills/` in your Android project and ask Claude Code to remove an approved feature.

### AI Insights

Optional, enabled in **Settings → AI Insights**. An AI model writes a short summary under the candidates, either once a night or on each visit. Feature names and counts are sent to OpenRouter.

### Settings

Configure per-app:
- **Days to look back** — 7 to 180 (default: 30)
- **People needed** — fewer than this means *not enough data* (default: 100)
- **Not reached below** and **Ignored below** — percentages (default: 1% each)
- **Data retention** — how many days of raw events to keep (default: 7)
- **AI Insights** — enable/disable and choose nightly vs. on-demand mode

---

## API Reference

**Base URL:** `http://localhost:8080/api/v1` with Docker Compose

Full request and response examples are in the portal under **Docs → API Reference**.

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
- `POST /apps/:appId/agent-token` · JWT
- `DELETE /apps/:appId/agent-token` · JWT
- `GET /apps/config?appId=<id>`
- `PUT /apps/:appId/config` · JWT

### Features
- `GET /apps/:appId/features` · JWT
- `GET /features/:featureId` · JWT
- `GET /features/:featureId/timeline` · JWT
- `PATCH /features/:featureId/ignore` · JWT
- `PATCH /features/:featureId/decision` · JWT
- `PATCH /features/:featureId/essential` · JWT
- `GET /apps/:appId/export` · JWT

### Removal
- `GET /apps/:appId/candidates` · JWT
- `GET /apps/:appId/transitions` · JWT

### Insights
- `GET /apps/:appId/insights` · JWT

### SDK
- `POST /events/batch` · API Key
- `POST /events/discover` · API Key

### Coding agents
- `POST /mcp` · Agent token — MCP over HTTP

### Cron
- `POST /cron/trigger` · JWT — manual trigger from the portal's "Check now" button
- `POST /cron/nightly` · Bearer `CRON_SECRET` — for an outside scheduler

The check has to run once a night. With `RUN_NIGHTLY_CHECK=true`, as in Docker Compose, the server does it itself at 02:00 UTC. Otherwise something outside has to call `/cron/nightly`, such as your hosting's scheduler.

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

    subgraph NIGHTLY ["Nightly check"]
        direction TB
        SCHED["The server itself (RUN_NIGHTLY_CHECK=true)\nor an outside scheduler, 02:00 UTC"]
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
        AGG["DailyAggregate\nFeatureDevice · AppDevice"]
        STATE["Feature · StateTransition"]
    end

    subgraph PORTAL ["Web Portal · React 18 + Vite"]
        DASH["Removal candidates\n+ decisions"]
        FEAT["Features"]
    end

    WM -->|"POST /api/v1/events/batch\nHTTPS · API Key"| ROUTER
    SCHED --> SVC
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
    participant Portal as Portal

    App->>SDK: User taps a UI element
    SDK->>SDK: Fingerprint + buffer the event
    SDK->>Server: Batch upload every 30 min
    Server->>Server: Nightly check (02:00 UTC): give every feature a reason
    Portal->>Server: What can be removed?
    Server-->>Portal: Candidates, reasons and numbers
```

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
2. Update `FeatureDevice` and `AppDevice`: when each device last saw and used each feature, and last used the app
3. Give every feature a reason from those two tables, and store the numbers with it
4. Write `StateTransition` rows for any features whose reason changed
5. Delete `RawEvent` rows older than 7 days, and device rows older than two look-back periods

### Web Portal

React 18 with React Router v6. App context lives in the URL (`/apps/:appId/...`) — no app ID in localStorage. Auth is JWT. The landing page (`/`) and docs (`/docs`) are public; all other routes require a valid token.

### Running your own server

`docker compose up -d` is enough for a team. Before real users' phones report to it:

- **Put HTTPS in front of it**, with a reverse proxy such as Caddy or a hosting provider. Release builds of Android apps refuse plain HTTP.
- **Back up the database:** `docker compose exec -T db pg_dump -U featurepulse featurepulse > backup.sql`
- **Know that anyone who reaches the portal can register.** They see only their own apps. Keep the portal inside your network if you don't want that; phones only need `/api/v1/events` and `/api/v1/apps/config`.

| Variable | Meaning |
|---|---|
| `FEATUREPULSE_PORT` | Port of the portal and API (default 8080) |
| `JWT_SECRET` | Signs logins. Without it a random one is created on the first start and kept |
| `OPENROUTER_API_KEY` | Turns on AI Insights |

Set them in a `.env` file next to `docker-compose.yml`. To update, run `git pull` and `docker compose up -d --build`; the database is migrated on start.

### Working on the code

See [CONTRIBUTING.md](CONTRIBUTING.md) for running the server and portal without Docker, and for the tests.

---

## DB & Server Efficiency

### Aggregation Pipeline

`RawEvent` rows are too numerous and too short-lived to judge features by. Every night they are turned into:

```
RawEvent (raw signal, 7-day TTL)
    ├─ DailyAggregate              people and events per feature per day, kept, for the charts
    └─ FeatureDevice + AppDevice   last seen / last used per device, kept for two look-back periods
            ↓  counted once per app
       Reason and evidence, stored on Feature
```

Daily counts of people cannot be added up, because the same person appears on many days. That is why the reasons use one row per feature and device. This is also the largest table: at most the number of features times the number of recent devices.

### Index Strategy

| Index | Table | Purpose |
|-------|-------|---------|
| `(appId, state)` | `Feature` | Features by reason |
| `(appId, date)` | `DailyAggregate` | Daily trend queries by app |
| `(featureId, deviceId)` | `FeatureDevice` | One row per device, counted per feature when checking |
| `(appId, date)` | `AppDailyStats` | Latest daily active users, for AI insights |
| `(featureId, changedAt)` | `StateTransition` | Transition history, newest first |
| `(featureId, timestamp)` | `RawEvent` | Aggregation scan during nightly run |

### Raw Event TTL

`RawEvent` rows are deleted after `eventRetentionDays` (default 7) by the nightly cron. This keeps the table small — only the rolling week's raw data — while the aggregate tables retain the full history. Once aggregated, raw events serve no further purpose.

### AI Insight Caching

In `nightly` mode, `AppInsight` is pre-computed during the cron run and stored in PostgreSQL. Portal loads are instant — no OpenRouter call at request time. In `on_demand` mode, the insight is generated fresh on each visit to the Removal page (higher latency, always current). The `AppInsight` table is a 1-to-1 with `App` — one row, overwritten each nightly run.

---

## DB Schema Explained

### Why these tables?

**`RawEvent`** is the raw signal — every tap captured by the SDK. It's short-lived (`eventRetentionDays`, default 7 days) because raw events are never used for classification directly; they exist only to feed the next aggregation run. Keeping them longer would grow the table unboundedly with no benefit.

**`DailyAggregate`** collapses raw events into one row per feature per day: how many times the feature was visible (impressions), how many times it was tapped (interactions), how many unique users saw it (uniqueViewers) and used it (uniqueUsers), and the resulting interaction rate. It is kept for the per-day chart.

**`FeatureDevice`** and **`AppDevice`** remember, per random device ID, when it last saw and used a feature and last used the app. The reasons are counted from them. Rows older than two look-back periods are deleted.

**`AppDailyStats`** stores DAU separately from feature aggregates. Without it, computing "how many unique users were active today" would require scanning `RawEvent` grouped by `sessionId` — expensive and impossible after the TTL window closes. One row per app per day makes DAU queries instant and retains the metric indefinitely.

**`StateTransition`** is an append-only audit log. When classification changes a feature's state, a `StateTransition` row is written rather than simply overwriting `Feature.state`. This preserves the full history — enabling the timeline view in the portal and making it possible to see when and why a feature got its reason.

**`AppInsight`** is a 1-to-1 with `App`. In `nightly` mode the AI summary is computed during the cron run (cost amortized at off-peak time) and stored here; the portal reads a cached row rather than making a real-time LLM call. In `on_demand` mode this table is bypassed.

### Key design decisions

- **Separation of raw events and aggregates:** A single running counter per feature would lose the time-series data needed for trend detection. Separate `DailyAggregate` rows preserve the temporal dimension while keeping the table small relative to raw events.
- **Feature ID is a content hash:** `Feature.id` is `SHA256(screenName + resourceId)` — the fingerprint. This means the same button is always the same feature regardless of when it was first seen or which session reported it. No deduplication step needed at ingestion time.
- **`RawEvent.featureId` is a soft reference:** Events can arrive before the `Feature` row is created (if the SDK sends a batch before the discover call completes). Using a string fingerprint instead of a foreign key avoids a race condition at ingestion.
- **Thresholds stored on `App`:** an app with 500 users and one with 5 million need different ones. For a single feature that is rarely used on purpose, mark it as essential instead.

---

## Contributing and security

Read [CONTRIBUTING.md](CONTRIBUTING.md) before sending a change. Report security problems privately, as described in [SECURITY.md](SECURITY.md).

---

## License

Copyright (C) 2026 Tamar Aloni

- **Android SDK and demo app** (`sdk/`, `sdk-compose/`, `demo-app/`): [Apache License 2.0](sdk/LICENSE). You can use the SDK in any app, including closed source ones.
- **Everything else**, including the server and the portal: [GNU AGPL v3](LICENSE). You can run it yourself for free. If you change it and let others use it over a network, you have to offer them your changed source code.

---

*University seminar project — Cellular Seminar, Year C Semester B*
