# FeaturePulse SDK — Google Play Data Safety Disclosure

Use this to fill out the Data Safety section in Google Play Console for apps that integrate FeaturePulse.

## Data collected

| Data type (Play category) | Collected? | Shared with 3rd parties? | Encrypted in transit? | User can request deletion? | Purpose |
|--------------------------|-----------|--------------------------|----------------------|---------------------------|---------|
| App interactions | Yes | No | Yes, if your server uses HTTPS | No, see below | Analytics |
| App info and performance (crash logs) | No | — | — | — | — |
| Device or other IDs | Yes (random UUID only, not hardware ID) | No | Yes, if your server uses HTTPS | No, see below | Analytics |

"Shared: No" assumes you host FeaturePulse yourself or that its host only processes data for you.

**Deletion requests:** FeaturePulse cannot look up one person, because the ID is random and linked to nobody. `FeaturePulse.disable()` stops collection on a device and deletes unsent data. What was already sent is deleted on the schedule below.

## Data NOT collected by FeaturePulse

Location, contacts, personal info (name, email, address), financial info, health info, photos, files, audio, video.

## Data retention

- Raw interaction events: deleted after the retention period set by the app developer (default 7 days, minimum 1 day)
- Per random device ID, the last time it was active and last saw and used each feature: deleted after twice the look-back period set by the app developer (default 60 days, maximum 360)
- Aggregated statistics, without device IDs: retained until the app developer deletes their FeaturePulse account

## User consent responsibilities

App developers integrating FeaturePulse are responsible for:
1. Disclosing FeaturePulse data collection in their own app's privacy policy
2. Complying with applicable privacy laws (GDPR, CCPA, etc.) for their user base
3. Offering an opt-out where the law requires one, by calling `FeaturePulse.disable()`
4. Keeping personal data out of Compose test tags and resource names, because those names are sent
