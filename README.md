# Broiler Farm Manager

A mobile-friendly web app for running a broiler (meat chicken) farm. Record each batch from the day chicks arrive to the day birds are sold, see costs and profit at a glance, and export everything to Excel or PDF.

Built with [TanStack Start](https://tanstack.com/start) (React and server functions in one project), SQLite on [Turso](https://turso.tech), and hosted free on [Netlify](https://www.netlify.com).

## Features

- **Batches:** arrival date, number of chicks, price per chick, and a two-phase or three-phase feeding programme.
- **Feed:** bags used, feed type (starter, grower, finisher) and price per bag.
- **Deaths:** daily deaths with a cause or note. Warns when deaths pass 5% of chicks.
- **Weight and feed conversion:** weekly average weights, a growth chart against a typical guide, and feed conversion ratio (FCR) worked out from feed bags and weight gained.
- **Vaccination reminders:** a standard schedule with due and overdue alerts on the home screen, one-tap "Mark given", and optional phone alerts.
- **Medication:** medicines and vaccines with their cost.
- **Other costs:** water, electricity, labour, bedding, fuel, heating and more.
- **Butchery tally:** record birds slaughtered and taken to the butchery, then record sales over the following days. The tally shows birds slaughtered, birds sold, birds still at the butchery and the total money received. Sales can be marked dressed (from the butchery) or live.
- **Dashboard:** age in days, birds alive, mortality %, total cost, revenue, profit or loss, cost per surviving bird, and a cost breakdown.
- **Export:** download a batch as an Excel workbook or a PDF report.
- **Several users:** everyone signs in with their own name and a shared farm access code. Each entry records who added it.
- **Works offline:** the app opens without signal, shows your last loaded data, and saves new entries on the phone to upload when you reconnect.
- **Phone and desktop:** bottom navigation on phones, a sidebar on larger screens, and light and dark themes.
- **Android app:** wrap the live site with Capacitor (see `docs/ANDROID.md`).

## Tech stack

| Part | Choice |
|---|---|
| Framework | TanStack Start (React 19, TanStack Router, server functions) |
| Build tool | Vite |
| Database | libSQL / SQLite (local file in development, Turso in production) |
| Hosting | Netlify (`@netlify/vite-plugin-tanstack-start`) |
| Offline | Service worker (`public/sw.js`) plus a local queue of unsent entries |
| Exports | `xlsx` and `jspdf` with `jspdf-autotable` |

## Getting started

You need Node.js 22 or newer.

```bash
git clone <your-repo-url>
cd broiler-farm
cp .env.example .env     # then edit .env
npm install
npm run dev              # http://localhost:3000
```

With `TURSO_URL` and `TURSO_TOKEN` left blank, the app stores data in a local `farm.db` file.

### Environment variables

| Variable | Purpose |
|---|---|
| `FARM_CODE` | The shared access code people type to sign in. |
| `SESSION_SECRET` | Long random text used to sign login cookies. Generate one with `openssl rand -base64 32`. |
| `TURSO_URL` | Your Turso database URL, like `libsql://your-db-name.turso.io`. |
| `TURSO_TOKEN` | Your Turso access token. |

Never commit your `.env` file. It is listed in `.gitignore`.

## Setting up the database (Turso)

```bash
curl -sSfL https://get.tur.so/install.sh | bash
turso auth signup
turso db create broiler-farm
turso db show broiler-farm --url         # your TURSO_URL
turso db tokens create broiler-farm      # your TURSO_TOKEN
```

The app creates its tables the first time it runs, so there is nothing else to set up.

## Deploying to Netlify

1. Push this repository to GitHub.
2. On Netlify, choose **Add new site → Import an existing project** and select the repository.
3. The build settings come from `netlify.toml`, so leave them as they are.
4. Under **Site configuration → Environment variables**, add `FARM_CODE`, `SESSION_SECRET`, `TURSO_URL` and `TURSO_TOKEN`.
5. Deploy, then open the site on your phone and choose **Add to Home screen**.

Netlify's free plan has a monthly credit allowance. A single farm's usage should stay well under it, but check the Netlify dashboard if the site ever pauses.

## Project structure

```
src/
  api.ts                 Server functions: sign-in, batches, entries
  router.tsx             Router setup
  routes/
    __root.tsx           Page shell and head tags
    index.tsx            The whole app UI
  server/
    db.server.ts         Database connection and table setup
    auth.server.ts       Signed-cookie sessions and access-code check
  lib/
    calc.ts              Record types, cost and mortality calculations
    export.ts            Excel and PDF export
    offline.ts           Offline cache and queue of entries waiting to upload
public/                  Web manifest, app icons and service worker (sw.js)
docs/ANDROID.md          Building the Android app with Capacitor
capacitor.config.ts      Capacitor settings
netlify.toml             Netlify build settings
```

## Security notes

- Everyone who knows `FARM_CODE` can see and change all farm data. Share it only with people you trust, and change it in Netlify if someone leaves.
- Keep `SESSION_SECRET` and `TURSO_TOKEN` private. If either leaks, generate a new one and update Netlify.
- Back up your records regularly by exporting to Excel.

## Offline use: what works and what doesn't

- **Works offline:** opening the app, viewing the last data you loaded, adding entries and marking vaccinations given.
- **Needs a connection:** signing in, creating or deleting batches, deleting saved entries, and downloading exports the first time.
- Entries made offline show a "Waiting to upload" tag and upload automatically when the phone is online and the app is open.
- Vaccination alerts appear when the app is opened. Alerts that arrive while the app is closed would need a push service.

## Ideas for later

- Separate owner and worker accounts
- Charts comparing batches
- Push notifications while the app is closed
- Editing entries instead of delete and re-add

## License

Private project. Add a license file if you decide to share the code.
