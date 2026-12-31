# Contributing

FeaturePulse answers one question: which features of an Android app can be removed, and why is it safe? General analytics, funnels and session recording are out of scope. For anything larger than a fix, open an issue first so we can agree on the direction.

## What is where

| Folder | What it is |
|---|---|
| `sdk/` | The Android SDK for views |
| `sdk-compose/` | Jetpack Compose support |
| `server/` | API, nightly check and MCP server (Express, Prisma, PostgreSQL) |
| `portal/` | The web portal (React, Vite) |
| `demo-app/` | TaskFlow, an app to try the SDK with |
| `skills/` | The skill coding agents use to remove a feature |

The rules that decide a feature's reason are in `server/src/services/classification.ts`.

## Running it without Docker

You need Node.js 20 and PostgreSQL 14 or later.

```bash
cd server
cp .env.example .env         # fill in DATABASE_URL and JWT_SECRET
npm ci
npx prisma migrate deploy
npm run dev                  # http://localhost:3000
npm run seed -- you@example.com   # optional: six demo apps with 60 days of data
```

```bash
cd portal
npm ci
npm run dev                  # http://localhost:5173
```

The demo app expects the Docker address. For this setup add `-PFP_SERVER_URL=http://10.0.2.2:3000` (`10.0.2.2` is your computer, seen from the emulator).

## Tests

The server tests **delete everything** in the database they run on, so give them their own:

```bash
createdb featurepulse_test
cd server
export DATABASE_URL=postgresql://postgres:postgres@localhost:5432/featurepulse_test
export JWT_SECRET=any_long_test_string CRON_SECRET=any_other_test_string NODE_ENV=test
npx prisma migrate deploy
npm test
```

```bash
./gradlew :sdk:testDebugUnitTest :sdk-compose:testDebugUnitTest   # JDK 17
cd portal && npm run build
```

CI runs all of these on every pull request.

## Pull requests

- Keep each one to a single change, and add a test that fails without it.
- Changing what the SDK collects? Update `docs/PRIVACY_POLICY.md`, `docs/SDK_DATA_DISCLOSURE.md` and the portal's privacy page in the same pull request.
- A feature's ID must stay the same between app releases. Changes to fingerprinting make every existing feature look new, so say so clearly.
- Never commit keys or connection strings, also not in documentation or examples.
