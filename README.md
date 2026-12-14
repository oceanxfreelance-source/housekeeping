# OceanX Housekeeping

OceanX Housekeeping is a room-management and housekeeping app from **OceanX**. Use it to track rooms, guests, stays, cleaning, maintenance and reports for your guesthouses, apartments or rooms. It runs in the browser and installs as an app on **Android** and **PC** (Windows, macOS, ChromeOS, Linux).

- **Stack:** Next.js 16 (App Router) · TypeScript · Tailwind CSS v4 · Supabase (Postgres, Auth, Storage, RLS) · Lucide · Recharts
- **Hosting:** Vercel, with Supabase as the backend
- **Plan:** one plan at **MVR 99/month** or **MVR 990/year** (prices are editable in Admin → Settings), paid by manual bank transfer and verified by an OceanX admin

---

## Features

| Area | What it does |
| --- | --- |
| Auth | Register, log in, log out, password reset by email, change email/password, sign out everywhere |
| Dashboard | Live counts from the database: occupancy, today's arrivals and departures, cleaning queue, completed cleaning, upcoming stays, room status chart |
| Properties & rooms | Multiple properties per account, each with its own timezone and check-in/check-out times. Rooms can be bulk-added. There are 8 room statuses (Available, Occupied, Reserved, Checkout today, Dirty, Cleaning, Maintenance, Out of service) |
| Guests & stays | Guest records and reservations. Overlapping bookings are blocked in the database. Check-in, check-out and departure-date changes are supported. Expected and actual check-out are stored separately, and full history is kept |
| Housekeeping | Cleaning tasks with **Start** and **Complete** buttons. Timestamps are recorded by the server and the duration is calculated from them. A task cannot be completed without a start time. Check-out creates or offers a cleaning task |
| Calendar | Day, week and month views of arrivals, departures, check-ins, check-outs and cleaning. Colour-coded and clickable |
| Room details | Current stay, quick actions (check in/out, start or complete cleaning, override status, out of service), maintenance and an activity timeline |
| Notifications | In-app alerts for arrivals, departures, overdue check-outs, rooms waiting for cleaning, completed cleaning and subscription reminders. Each type can be switched off |
| Team (staff accounts) | **Settings → Team**: the owner creates logins for housekeepers, maintenance staff and supervisors, with pause, password reset and remove. Staff use a separate mobile app at `/staff` to see the rooms to clean, start and finish cleaning, take guest requests, set DND / Make Up Room and report problems. They cannot see guest details, reports, billing or settings |
| Guest requests by QR | Each room has a QR code (printable sheet at **Rooms → QR codes**). Guests scan it, with no app or login, to ask for towels, toiletries, water, laundry, a repair or anything else, and to turn Do Not Disturb or Make Up Room on or off. Requests appear live in **Requests** and in the staff app, with notifications |
| DND / Make Up Room / VIP | Room flags shown on room cards, cleaning tasks and the staff app. Check-out clears both flags, and finishing a cleaning clears Make Up Room. Guests can be marked VIP |
| Reports | Occupancy, arrivals, departures, cleaning, cleaning duration, room cleaning history, **guest requests** (volume by type, average response and completion time) and **staff performance**. Filter by date, property and room; export to **CSV** or **PDF** |
| Search | Global search (⌘K / Ctrl K) across rooms, guests, stays and properties |
| Subscription | Bank-transfer instructions, payment submission with receipt upload, and payment and subscription history |
| Admin | Separate `/admin` area: customers, subscriptions (activate, extend, suspend, reactivate), payment verification, plan prices and bank details |

### Business rules enforced in the database

These rules live in Postgres (constraints, triggers, RLS and `SECURITY DEFINER` functions), so the API cannot bypass them:

1. **No overlapping stays in a room.** A `btree_gist` exclusion constraint covers reserved and checked-in stays, and a room can have only one checked-in stay.
2. **Check-out keeps history.** It records the actual check-out time, marks the room dirty, and creates a cleaning task (or offers one, depending on the property setting).
3. **Server timestamps.** `started_at` and `completed_at` are set by triggers. Duration is a generated column, and a task cannot complete without a start.
4. **A room is not available until it is cleaned** or an owner manually overrides it. Overrides require a reason and are logged.
5. **Changing a departure date** moves any pending cleaning task to the new date.
6. **The property timezone** is used for "today", the calendar, reports and timestamps.
7. **Users are isolated** by RLS on every table. Composite foreign keys `(id, owner_id)` stop anyone linking to another user's rows.
8. **Multiple properties** per account.
9. **An activity history** is written by triggers and is append-only.
10. **Admin functions** check the role on the server (`assert_admin()` in the database, plus `requireAdmin()` in the app). Payments are never marked verified automatically.

---

## 1. Create the Supabase project

1. Create a project at <https://supabase.com>.
2. Apply the migrations in `supabase/migrations/`, in filename order. Either:
   - **Supabase CLI:**
     ```bash
     npx supabase link --project-ref <your-project-ref>
     ```
     ```bash
     npx supabase db push
     ```
   - **or the SQL editor:** paste and run each file in order:
     `20261214000100_schema.sql`, `…0200_business_logic.sql`, `…0300_admin_and_subscriptions.sql`, `…0400_rls_policies.sql`, `…0500_storage.sql`.
3. **Authentication → URL configuration**
   - Site URL: `https://your-domain` (your Vercel URL)
   - Redirect URLs: `https://your-domain/auth/callback`, `https://your-domain/auth/confirm`, and `http://localhost:3000/auth/callback` for development.
4. **Authentication → Providers → Email:** keep *Confirm email* on for production. When it is off, users are signed in straight after registering.
5. **Make yourself an OceanX admin.** Either set `OCEANX_ADMIN_EMAILS=you@oceanx.example` in Vercel and redeploy, or register in the app first and then run this in the SQL editor:
   ```sql
   update public.profiles set role = 'admin' where email = 'you@oceanx.example';
   ```
   Users cannot change the `role` column from the app; a trigger blocks it.
6. **Payment details.** In the app, go to **Admin → Settings** and enter the bank name, account name and number, support contacts, prices and trial length. Customers see these on **Settings → Subscription**.
7. **Optional: expire subscriptions on a schedule.** The app already treats lapsed subscriptions as expired when it reads them. To also update the stored status, enable `pg_cron` and run:
   ```sql
   select cron.schedule('expire-subscriptions', '15 0 * * *', $$select public.expire_subscriptions()$$);
   ```

## 2. Run locally

```bash
cp .env.example .env.local
```
Fill in `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY` and `NEXT_PUBLIC_SITE_URL` from **Project Settings → API**, then install and start:

```bash
npm install
```
```bash
npm run dev
```

Open <http://localhost:3000>.

### Environment variables

| Name | Where | Purpose |
| --- | --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` | app | Supabase project URL |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | app | Public anon key. Safe in the browser because RLS protects all data |
| `NEXT_PUBLIC_SITE_URL` | app | Public URL used in email links (no trailing slash) |
| `SUPABASE_SERVICE_ROLE_KEY` | server only (optional) | Set automatically by the Vercel Supabase integration. When present, sign-up creates accounts already confirmed (no confirmation email), and the server can grant admin to `OCEANX_ADMIN_EMAILS`. Used only in `src/lib/supabase/admin.ts` (`server-only`). **Never** prefix it with `NEXT_PUBLIC_` |
| `OCEANX_ADMIN_EMAILS` | server only (optional) | Comma-separated emails that are made OceanX admins when they sign in. Needs `SUPABASE_SERVICE_ROLE_KEY` |
| `OCEANX_PLATFORM_KEY` | server only (optional) | Shared secret (32+ characters) that lets OceanX Admin (admin.oceanx.app → Super Admin → OceanX Housekeeping) manage customers, payments and the plan through `/api/platform/*`. The same value is set as `HOUSEKEEPING_PLATFORM_KEY` in OceanX Admin. Unset = the API answers 404 |

## 3. Deploy to Vercel

**Easiest:** in the Vercel project, open **Storage → Create Database → Supabase** and connect it to the project. Vercel then sets the Supabase variables automatically. `npm run build` runs `scripts/migrate.mjs` first, which applies any new files in `supabase/migrations/` to the connected database using `POSTGRES_URL_NON_POOLING`. Each file runs once and is tracked in `oceanx_meta.migrations`. Without that variable, the build skips migrations.

**Region and domain.** `vercel.json` pins server functions to `sin1` (Singapore), the same region as the Supabase database. Every page makes several database calls, so keeping them in one region matters most for speed. If your database is elsewhere, change `regions` to match it. The live app runs at `https://housekeeping.oceanx.app` (`NEXT_PUBLIC_SITE_URL`). The old `oceanx-housekeeping.vercel.app` address redirects there (see `src/proxy.ts`).

**Manual setup:**


1. Push this repository to GitHub and import it in Vercel. Framework: Next.js; defaults are fine.
2. Add the three `NEXT_PUBLIC_*` variables for Production and Preview. Set `NEXT_PUBLIC_SITE_URL` to the production URL.
3. Deploy, then update Supabase's Site URL and Redirect URLs to the deployed domain (step 1.3).

## 4. Install as an app (Android + PC)

OceanX Housekeeping is a Progressive Web App. It has a web manifest, icons including a maskable one, and a service worker with an offline screen. Private data is never cached on the device.

- **Android (Chrome):** open the site, then tap **Install app** in the side menu, or use ⋮ → *Install app*. It opens full screen, like a native app, from the home screen.
- **Windows / macOS / Linux / ChromeOS (Chrome or Edge):** click **Install app** in the sidebar, or the install icon in the address bar. It runs in its own window and appears in the Start menu or Dock. Shortcuts for Dashboard, Housekeeping, New stay and Calendar are included.
- **iPhone/iPad (Safari):** Share → *Add to Home Screen*.

### Optional: publish on Google Play

Wrap the deployed PWA as a Trusted Web Activity with [Bubblewrap](https://github.com/GoogleChromeLabs/bubblewrap):

```bash
npx @bubblewrap/cli init --manifest https://your-domain/manifest.webmanifest
```
```bash
npx @bubblewrap/cli build
```

Bubblewrap prints your signing key's SHA-256 fingerprint. Put it in `public/.well-known/assetlinks.json`:

```json
[{ "relation": ["delegate_permission/common.handle_all_urls"],
   "target": { "namespace": "android_app", "package_name": "com.oceanx.housekeeping",
               "sha256_cert_fingerprints": ["<YOUR:FINGERPRINT>"] } }]
```

Redeploy, then upload the generated `.aab` to the Play Console. For a Microsoft Store listing, [PWABuilder](https://www.pwabuilder.com) can package the same URL.

## 5. Tests and checks

```bash
npm run typecheck
```
```bash
npm run lint
```
```bash
npm run build
```

**Database integration tests** (`tests/db/business-rules.test.mjs`) exercise RLS isolation, overlap prevention, check-in/out, cleaning timestamps and durations, room availability, departure changes, payments and admin protection. They create throwaway users, so run them against a **local or staging** Supabase, never production. They read `.env.local` and need `SUPABASE_SERVICE_ROLE_KEY`:

```bash
npm run test:db
```

## Project layout

```
src/
  app/
    (auth)/            login, register, forgot password
    (app)/             signed-in shell; settings + notifications
      (modules)/       subscription-gated modules (dashboard, rooms, stays, …)
    admin/             OceanX admin area (server-side role check)
    auth/              email callback / confirm routes
    manifest.ts        PWA manifest
  components/          UI kit and feature components
  lib/
    actions/           server actions (all mutations)
    supabase/          server/browser clients + session proxy
  proxy.ts             auth/session proxy (Next 16 "middleware")
public/sw.js           service worker · public/offline.html · public/icons/
supabase/migrations/   schema, business logic, admin, RLS, storage
tests/db/              database integration tests
```

## Security notes

- All data access goes through Supabase with the user's session. RLS is enabled on every table, and the `anon` role has no table access.
- Mutations run as server actions. Each one re-checks authentication and subscription status, and the database enforces the same rules again.
- Admin operations are `SECURITY DEFINER` functions that call `assert_admin()`. The `/admin` routes also call `requireAdmin()` on the server.
- Payment receipts are stored in a **private** storage bucket, in a folder per user. Only the owner and admins can read them, through short-lived signed URLs.
- Staff accounts are created on the server with the service-role key. They have **no table access** to their employer's data. Everything goes through `staff_*` database functions, which check on every call that the caller is an active team member and that the employer's subscription is active.
- The guest QR page works without a login, but only through `guest_*` functions. These require the room's 64-character random token and are rate-limited: at most 6 open requests per room and 4 per 10 minutes. The owner can issue a new code for a room at any time.
- A subscription becomes active only when an admin verifies a payment or activates it manually.

© OceanX. All rights reserved.
