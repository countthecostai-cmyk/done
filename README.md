# Done and Doer iPhone apps

One Expo (React Native) codebase that builds two App Store apps:

| App | Variant | Bundle ID | Talks to |
| --- | --- | --- | --- |
| Done (people who need something done) | `APP_VARIANT=done` (default) | `com.countthecost.done` | https://done-tau-roan.vercel.app |
| Doer (people who do the work) | `APP_VARIANT=doer` | `com.countthecost.doer` | https://doer-virid.vercel.app |

Both use the same Supabase backend as the websites. Reads go straight to
Supabase (row level security is the boundary). Writes go through the website's
`/api/mobile/[action]` route, which runs the website's own server actions, so
pricing, payments and status rules stay in one place.

Native iOS tab bar (expo-router NativeTabs with SF Symbols), native stacks with
large titles, sheets for forms, haptics, camera proof-of-work photos, Apple Maps
directions, and push alerts.

## What has to be live first

1. **Website phone API.** The `mobile-api` branch of `done` and `doer` adds
   `/api/mobile/*`. It is a fast-forward of `main`. Merge it to `main` so the
   production sites serve it.
2. **Migration `0014_push_tokens.sql`** (in the `done` repo) applied to the
   live Supabase database. Without it everything works except push alerts.
3. **Stripe secret key** in Vercel, for checkout and payouts (same as the web).

## Run it

```bash
npm install
npm start            # Done
npm run start:doer   # Doer
```

Preview with sample data and no backend:

```bash
EXPO_PUBLIC_DEMO=1 npm run web
```

Checks: `npm run typecheck` and `npm run lint`.

## Build for TestFlight

Needs an Expo account and an Apple Developer account.

```bash
npx eas-cli login
npx eas-cli init                     # once per app; set EAS_PROJECT_ID_DONE and EAS_PROJECT_ID_DOER
npx eas-cli build -p ios --profile done-production
npx eas-cli build -p ios --profile doer-production
npx eas-cli submit -p ios --profile done-production
```

Push alerts need an APNs key, which `eas credentials` sets up.

## Layout

- `app.config.ts` picks the app from `APP_VARIANT`.
- `src/app` is the router. `(tabs)` holds Home, Tasks or My jobs, Earnings
  (Doer only), Alerts and Account.
- `src/features/done`, `src/features/doer`, `src/features/shared` hold screens.
- `src/lib` holds Supabase, auth, the API client, push and demo data.
