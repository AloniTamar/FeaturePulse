# FeaturePulse Portal

Web dashboard for the FeaturePulse Android SDK — React 18, React Router v6, TypeScript, Tailwind, and Vite.

## Running locally

```bash
npm install
npm run dev        # http://localhost:5173
```

The portal talks to the FeaturePulse backend (`server/`, default `http://localhost:3000`). Auth is JWT-based; app context lives in the URL (`/apps/:appId/...`), not localStorage.

## Routes

```
/login
/apps                          ← Apps management page
/account                       ← Profile, password, delete account
/docs
/apps/:appId/dashboard
/apps/:appId/features
/apps/:appId/features/:id
/apps/:appId/transitions
/apps/:appId/analytics
/apps/:appId/settings
```

## Build

```bash
npm run build       # tsc -b && vite build
npm run lint
```

See the project root [`CLAUDE.md`](../CLAUDE.md) and [`README.md`](../README.md) for full architecture and API documentation.
