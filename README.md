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
