# M-fuga

*M-fuga* comes from *kufuga*, Swahili for "to rear animals", with the "M-" for mobile, as in M-Pesa. It is a broiler farm manager built for people who keep records on a phone.

A mobile-friendly web app for running a broiler (meat chicken) farm. Record each batch from the day the chicks arrive to the day the last bird is sold. See costs, deaths, growth, feed conversion, vaccinations and profit at a glance, and download everything as Excel or PDF.

It is built with [TanStack Start](https://tanstack.com/start) (React and server code in one project), stores data in [Turso](https://turso.tech) (SQLite), and runs free on [Netlify](https://www.netlify.com). It installs on a phone like an app and keeps working without signal.

## Features

**Record keeping**
- **Batches:** arrival date, number of chicks, price per chick, feeding programme (two-phase or three-phase) and feed bag size.
- **Feed:** bags used, feed type (starter, grower, finisher) and price per bag.
- **Deaths:** daily deaths with a cause or note. Warns when deaths pass 5% of chicks.
- **Weight and feed conversion:** weekly average weights, a growth chart against a typical guide, and feed conversion ratio (FCR) worked out from feed bags and weight gained.
- **Vaccines and medicines:** a standard vaccination schedule with due and overdue reminders, one-tap "Mark given", and a log of medicines with their costs.
- **Phone alerts:** a morning alert on your phone when a vaccination is due, even when the app is closed.
- **Costs:** water, electricity, labour, bedding, fuel, heating, slaughter and processing, and more.
- **Harvest window and closing a batch:** a bar shows how close each batch is to the sell window (day 28 to day 42), with a warning once it passes day 42. When the birds are sold, close the batch to lock its final results. Closed batches stop ageing, stop sending vaccination alerts, and can be reopened if you need to correct something.
- **Butchery tally:** record birds slaughtered and taken to the butchery, then record sales over the following days. The tally shows birds slaughtered, birds sold, birds still at the butchery and the total money received. Sales can be marked dressed (from the butchery) or live.

**Overview**
- **Compare batches:** pick a measure (cost per bird, deaths, FCR, weight, money per bird or profit) and see every batch side by side, with a growth chart overlaying all batches and a results table.
- Home screen with birds on the farm, birds at the butchery, deaths, average weight, FCR, feed used, total cost, money in, average money per bird, and profit or loss.
- A cost breakdown showing where the money went.

**Sharing and devices**
- **Separate accounts.** Anyone can create an account with an email or phone number and a password. Each account sees only its own batches, so one M-fuga site can serve many farmers. Sign-up can require an invitation code.
- Bottom navigation on phones, a sidebar on larger screens, and light and dark themes.
- Works offline. The app opens without signal, shows the last data it loaded, and saves new entries on the phone to upload when the connection returns.
- Download any batch as an Excel workbook or a PDF report.
- **Edit entries and batch details** after saving, instead of deleting and re-adding.
- **English and Kiswahili.** Switch language from the sign-in screen or the More tab. Exports and phone alerts follow the language you chose.

## Install on a phone

Open the site address from your Netlify dashboard (for example `https://your-name.netlify.app`).

| Device | How to install |
|---|---|
| Android (Chrome) | Menu, then **Add to Home screen** or **Install app** |
| iPhone (Safari) | **Share**, then **Add to Home Screen** (must be Safari) |
| Computer (Chrome or Edge) | Click the install icon at the right end of the address bar |

Open it once with internet so it can save itself for offline use.

### Sharing with workers or family

Send them the site address, and the invitation code if you use one. They install the app the same way, tap **Create account**, and start their own batches. Nobody can see anyone else's records.

An account holds one farm. If a worker helps on your farm, they currently use your login. Separate worker logins for one farm are on the list of ideas below.

An Android app file (APK) is also possible. See [docs/ANDROID.md](docs/ANDROID.md).

## Using the app

1. **Add a batch** on the day the chicks arrive, with the chick count, price per chick, feeding programme and bag size.
2. **Feed:** add an entry each time you open or buy bags.
3. **Flock:** record deaths as they happen, and weigh about 20 birds once a week to enter the average weight.
4. **Health:** tap "Mark given" when a vaccine is done, and log any medicines.
5. **Money, Costs:** add water, electricity, labour and other costs as you pay them.
6. **Money, Butchery:** each time you take birds to the butchery, record how many.
7. **Money, Sales:** as the butchery sells birds, record the birds sold and the money received. Choose "Dressed" for butchery sales or "Live" for birds sold straight from the farm.
8. **Home** shows progress at any time, and the harvest window bar shows when the birds are ready to sell.
9. When all the birds are sold, tap **Close batch** on Home. The records lock, and you can still compare the batch and download Excel or PDF. Use **Reopen batch** if you need to fix something. Use **More** to download Excel or PDF.

To fix a mistake, tap **Edit** on any entry, change it and save. Batch details (name, date, chicks, price, bag size) can be edited from **More**. To compare batches, open **Home** and choose **Compare**.

The app stops you slaughtering more birds than are left, or selling more dressed birds than are at the butchery, so the tally stays correct.

The vaccination schedule is a common broiler programme (days 7, 14, 21 and 28). Confirm doses and dates with your vet or vaccine supplier. The growth guide is approximate, so check your breed's own chart.

## Tech stack

| Part | Choice |
|---|---|
| Framework | TanStack Start (React 19, TanStack Router, server functions) |
| Build tool | Vite |
| Database | libSQL / SQLite (local file in development, Turso in production) |
| Hosting | Netlify (`@netlify/vite-plugin-tanstack-start`) |
| Offline | Service worker (`public/sw.js`) plus a local queue of unsent entries |
| Phone alerts | Web Push (`web-push`) sent by a daily Netlify scheduled function |
| Exports | `xlsx` and `jspdf` with `jspdf-autotable` |

## Run it on your computer

You need Node.js 22 or newer.

```bash
git clone <your-repo-url>
cd broiler-farm
cp .env.example .env     # then edit .env
npm install
npm run dev              # http://localhost:3000
```

With `TURSO_URL` and `TURSO_TOKEN` left blank, data is stored in a local `farm.db` file. Offline mode only works on the deployed site, not in `npm run dev`.

### Environment variables

| Variable | Purpose |
|---|---|
| `ADMIN_LOGIN` | The owner's email or phone number. Signing up with it makes that account the admin, and hands it any batches saved before accounts existed. |
| `SIGNUP_CODE` | An invitation code people must enter to create an account. If blank, the old `FARM_CODE` is used. Leave both blank, or set `SIGNUP_OPEN=true`, to let anyone sign up. |
| `SIGNUP_OPEN` | Set to `true` to allow public sign-up without a code. |
| `SESSION_SECRET` | Long random text used to sign login cookies. Generate one with `openssl rand -base64 32`. |
| `TURSO_URL` | Your Turso database URL, like `libsql://your-db-name.turso.io`. |
| `TURSO_TOKEN` | Your Turso access token. |
| `VAPID_PUBLIC_KEY` | Public key for phone alerts. Create the pair with `npx web-push generate-vapid-keys`. |
| `VAPID_PRIVATE_KEY` | Private key for phone alerts. Keep it secret. |
| `VAPID_SUBJECT` | A contact address for the alert service, like `mailto:you@example.com`. |

Never commit your `.env` file. It is listed in `.gitignore`.

## Set up the database (Turso)

```bash
curl -sSfL https://get.tur.so/install.sh | bash
turso auth signup                        # add --headless if the terminal can't open a browser
turso db create broiler-farm
turso db show broiler-farm --url         # your TURSO_URL
turso db tokens create broiler-farm      # your TURSO_TOKEN
```

The app creates and updates its tables automatically the first time it runs.

## Deploy to Netlify

1. Push this repository to GitHub (a private repository is safer for a farm app).
2. On Netlify, choose **Add new site, Import an existing project** and select the repository.
3. The build settings come from `netlify.toml`, so leave them as they are.
4. Under **Site configuration, Environment variables**, add `SESSION_SECRET`, `TURSO_URL`, `TURSO_TOKEN`, `ADMIN_LOGIN` and `SIGNUP_CODE`. Mark the secrets as secret.
5. Deploy. Every `git push` to the main branch redeploys the site automatically.

**Powered by Netlify badge:** new public projects on the Free plan show a small badge in the bottom-right corner. To hide it, go to **Project configuration, General, Powered by Netlify badge** and turn it off.

Netlify's free plan has a monthly credit allowance. One farm's usage should stay well under it, but check the dashboard if the site ever pauses.

## Accounts and sign-up

Everyone creates their own account with an email or phone number and a password (at least 8 characters). Kenyan numbers like `0712 345 678` and `+254 712 345 678` are treated as the same number.

**First-time setup of the owner account**
1. In Netlify, set `ADMIN_LOGIN` to your own email or phone number, and `SIGNUP_CODE` to an invitation code only you know. Redeploy.
2. Open the site and tap **Create account**. Use exactly the email or number you set as `ADMIN_LOGIN`, and enter the invitation code.
3. That account is the admin and now owns every batch you saved before accounts existed. Until you do this, those older batches are hidden from everyone, so do it before you share the link.

**Letting other people in:** send them the site address and the invitation code. To close sign-up again, change `SIGNUP_CODE`.

**Passwords:** people can change their own under **More, Change password**, which signs them out on other phones. A forgotten password is reset by the admin under **More, Accounts**.

## Phone alerts while the app is closed

Alerts are optional. Without the keys below, everything else works and the alert button simply reports that alerts are not set up.

1. Create a key pair on your computer:
   ```bash
   npx web-push generate-vapid-keys
   ```
2. Add `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY` and `VAPID_SUBJECT` to your `.env` and to **Netlify, Environment variables**, then redeploy.
3. On each phone, open the installed app, go to **More, Vaccination alerts** and tap **Turn on phone alerts**.

A Netlify scheduled function (`netlify/functions/daily-reminders.mts`) runs every day at 08:00 Nairobi time. It sends one alert per phone listing vaccinations that are due tomorrow, due today, or up to 7 days overdue, in the language chosen on that phone.

- Alerts work only on the deployed site, not in `npm run dev`. Scheduled functions run on production deploys.
- On iPhone, alerts need iOS 16.4 or newer and the app added to the Home Screen.
- If a phone stops receiving alerts, turn them off and on again from the More tab.

## Project structure

```
src/
  api.ts                 Server functions: sign-in, batches, entries
  router.tsx             Router setup
  routes/
    __root.tsx           Page shell and head tags
    index.tsx            The whole app interface
  server/
    db.server.ts         Database connection and table setup
    auth.server.ts       Signed-cookie sessions and access-code check
  lib/
    calc.ts              Record types, schedules, cost, FCR and tally calculations
    export.ts            Excel and PDF export
    offline.ts           Offline cache and queue of entries waiting to upload
    push.ts              Turning phone alerts on and off
    i18n.ts              English and Kiswahili text
    useLang.ts           Language hook for the interface
    brand.ts             The app name and tagline
  styles.css             Theme and layout (60% neutral, 30% green, 10% amber)
public/                  Web manifest, app icons (a hen) and service worker (sw.js)
netlify/functions/       Daily vaccination alert sender (scheduled function)
docs/ANDROID.md          Building an Android app with Capacitor
capacitor.config.ts      Capacitor settings
netlify.toml             Netlify build settings
vite.config.ts           Vite and TanStack Start setup
```

## Offline use: what works and what doesn't

- **Works offline:** opening the app, viewing the last data you loaded, adding entries and marking vaccinations given. This needs one visit with internet first: open the installed app online, sign in and wait for it to load. Then open **More, Offline mode**, which should say "Ready for offline use". If it says "Not ready yet", tap **Prepare for offline use**, then close and reopen the app. After that it opens without signal.
- **Needs a connection:** signing in, creating or deleting batches, deleting saved entries, and downloading exports the first time.
- Entries made offline show a "Waiting to upload" tag and upload automatically when the phone is online and the app is open.
- Phone alerts come from the server, so they arrive even when the app is closed (see above).
- Comparing batches and editing saved entries need a connection. Entries still waiting to upload can be edited offline.

## Troubleshooting

| Problem | What to do |
|---|---|
| Cannot sign up: wrong invitation code | Check `SIGNUP_CODE` (or `FARM_CODE`) in Netlify has no quotes or spaces, then redeploy. |
| Someone forgot their password | The admin opens **More, Accounts** and taps **Reset password**, then gives them the temporary password. |
| Too many tries | After 5 wrong passwords an account waits 15 minutes before trying again. |
| Local changes to `.env` not picked up | Stop `npm run dev` and start it again. |
| Data missing after deploying | Make sure `TURSO_URL` and `TURSO_TOKEN` are set in Netlify. Without them the app uses a temporary local file. |
| Site shows an old version on a phone | Close and reopen the app once or twice so the service worker picks up the new version. |
| `npm install` complains about Vite | Use Vite 8 or newer, which the latest TanStack Start needs. |
| No phone alerts arrive | Check the three `VAPID_` variables are set in Netlify and redeployed, turn alerts on from the installed app, and on iPhone make sure the app is on the Home Screen. |
| Excel or PDF download does nothing | Check the phone allows downloads for the site, then try again with internet. |

## Security notes

- Each account sees only its own batches. Passwords are stored as salted scrypt hashes, never as text, and nobody, including the admin, can read them.
- There is no email reset, because the app does not send email. The admin resets passwords instead, so keep your own password safe and use a phone number or email you can still reach.
- The invitation code is the only thing stopping strangers from creating accounts. Change `SIGNUP_CODE` in Netlify if it leaks. Existing accounts keep working.
- The admin can see who has an account and how many batches each has, but not their records.
- Keep `SESSION_SECRET` and `TURSO_TOKEN` private. If either leaks, generate a new one and update Netlify.
- Download an Excel copy of each batch when it finishes, as a record outside the database.

## Ideas for later

- Worker logins that share one farm, with owner and worker roles
- Charts comparing batches
- Alerts for low feed or unusual deaths
- Sharing a read-only report link with a buyer or lender

## License

Private project. Add a license file if you decide to share the code.
