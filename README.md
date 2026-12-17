# ITSY: I Told You So

Seal a prediction in your vault, choose when it opens, and nobody (not even you) can change it. When it opens, mark it **Called it** or **Missed** and share the receipt.

Built with [Expo](https://expo.dev) (React Native) for iPhone and Android, with a [Supabase](https://supabase.com) backend that enforces the seal on the server.

## Try it on your phone

1. Install **Expo Go** from the App Store or Google Play.
2. On a computer with [Node.js](https://nodejs.org) 22 or newer:
   ```bash
   npm install
   npx expo start
   ```
3. Scan the QR code with your phone's camera (iPhone) or the Expo Go app (Android).

Until Supabase is connected, the app keeps calls on the phone only ("Saved on this phone"). Use **In 1 minute (test)** to run the whole loop quickly.

## Connect the online vault (Supabase)

1. Create a free project at [supabase.com](https://supabase.com).
2. Run the SQL in `supabase/migrations/` (SQL editor, or `npx supabase db push`).
3. In Authentication > Sign In / Providers, keep Email on. In the "Magic Link" email template, include `{{ .Token }}` so people get a 6-digit code.
4. Copy `.env.example` to `.env.local` and fill in the project URL and publishable key.
5. Restart `npx expo start`. The app now asks people to sign in, and every call is sealed by the server.

## What enforces what

| Rule | Where |
| --- | --- |
| Sealed with server time and a SHA-256 fingerprint | `vault_call` in the migration |
| Nobody can edit a sealed call, including admins | `calls_guard` trigger |
| Only the owner can read their calls | Row level security |
| Mark once, only after it opens | `mark_call` + trigger |
| Free plan: 5 locked calls | `vault_call` |

A receipt's fingerprint is `sha256("itsy-v1|<owner id>|<sealed ms>|<opens ms>|<words>")`, so anyone can re-check it.

## Checks

```bash
npm test               # app rules (badges, limits, dates)
npm run typecheck
npm run lint
scripts/test-db.sh     # vault rules against a local Postgres 16
```

## Project layout

- `src/app/` screens: vault, new call, call (locked / open / receipt), sign in, profile
- `src/lib/` rules, storage (device or Supabase), notifications, theme
- `supabase/` database migration and tests
