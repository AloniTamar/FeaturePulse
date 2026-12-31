# FeaturePulse Privacy Policy

Last updated: 2026-12-31

This policy covers servers run by the FeaturePulse project. FeaturePulse can also be self-hosted: the data then goes only to that server, and whoever runs it is responsible for it.

## What data we collect

The FeaturePulse SDK collects the following data from end-users of apps that integrate it:

| Data | Description |
|------|-------------|
| UI interaction events | Element type, the name developers gave the element, its position in the layout, screen name, event type (tap/impression), timestamp. Never the text on screen |
| Session ID | Random UUID generated per app session — not linked to any user account |
| Device ID | Random UUID generated on first SDK init — not a hardware identifier |

The FeaturePulse web portal collects: email address and password hash (bcrypt) for account authentication.

## What we do NOT collect

- Real names, phone numbers, or government IDs
- Hardware device identifiers (IMEI, MAC address, advertising ID)
- Location data
- Photos, contacts, or files
- Any data about end-users' identities

## How data is used

Interaction events are used solely to count how many people see and use each feature. Raw events are automatically deleted after the configured retention period (default: 7 days). For each random device ID we also keep the last time it was active and the last time it saw and used each feature. These are deleted after twice the period the app looks back (default: 60 days, at most 360). Aggregated statistics, which contain no device IDs, are retained until the app developer deletes their account.

## Who we share data with

| Provider | Purpose | DPA |
|----------|---------|-----|
| Railway | Server hosting + PostgreSQL database | railway.app/legal/privacy |
| OpenRouter | AI insights (only if enabled per-app) | openrouter.ai/privacy |

## Your rights

- **End users of an app:** The app can offer an opt-out that calls `FeaturePulse.disable()`. It stops collection on that device and deletes data not sent yet. Data already sent is not linked to a person, so it cannot be looked up on request; it is deleted on the schedule above.
- **Right to erasure (portal accounts):** Delete your account via the portal (Settings → Delete Account). This permanently deletes all apps, features, events, and aggregates.
- **Data portability:** Export your feature data as CSV from the portal Features page.
- **Contact:** tamaraloni11@gmail.com

## Jurisdiction

This policy is governed by the laws of Israel.
