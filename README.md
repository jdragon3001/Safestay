# SafeStay

A public map of tonight's open shelter beds, updated by the shelters themselves,
with a 30-minute hold so walking there is not a gamble.

- **Seeker** (`/`) — no account. One question (who's staying), then a map. Green
  means a bed for *them* is free right now. One tap holds it for 30 minutes
  under their first name, which they give at the door.
- **Shelter admin** (`/admin`) — sets capacity, marks beds filled, and sees
  incoming holds arrive live with a countdown and Arrived / No-show.

**Status:** working demo / prototype. The website, shelter admin and phone app run
against the made-up demo shelters below (Bloomington, IN). It has not been
through a store release, and the shelters in it are fake. The `/lite` page is a
no-JavaScript version for basic phones. A text-message (SMS) channel exists only
on the `sms-and-basic-phones` branch and was written without being built or run.
Not production software: do not rely on it to place real people.

Full product decisions and data model: [`docs/PRD.md`](docs/PRD.md).

## Run it

Needs Docker running.

```bash
pnpm install
supabase start                                     # ports are remapped to 554xx
supabase db reset --db-url "postgresql://postgres:postgres@127.0.0.1:55422/postgres"
pnpm build && pnpm start -p 3210
```

Then open http://127.0.0.1:3210 — Supabase Studio is at http://127.0.0.1:55423.

`.env.local` already points at the local stack. `pnpm dev` also works, but the
demo check below runs against the production build.

## Signing in as a shelter admin

Go to **http://127.0.0.1:3210/admin/login** — or tap "Shelter staff sign in" at
the bottom of the seeker's first screen.

## Demo logins

`shelter1@safestay.demo` … `shelter5@safestay.demo`, password `demo1234`.
One account per shelter, alphabetical — `shelter1` is Anchor House.

## Platform admin

New shelters sign up at `/admin/join` and stay hidden until the platform admin
approves them at `/admin/platform`, which also lists "no bed" reports per
shelter. Nobody is a platform admin by default. Create a normal account at
`/admin/join`, then run once in the Supabase SQL editor:

```sql
insert into platform_admins
select id from auth.users where email = 'you@example.com';
```

## Verify it

```bash
node scripts/demo-check.mjs
```

Drives a real browser through the whole loop: a seeker holds a bed, the admin
sees it pushed in live, marks them arrived, and the public count drops. Writes
screenshots to `./screenshots`.

## How it holds together

Availability is **computed, never stored**:

```
available = total − occupied − (holds that are still 'held' and not yet expired)
```

So a hold that nobody follows up on stops counting the moment it expires. There
is no cron, no sweeper, and nothing to go wrong overnight.

Everything the public can do goes through `SECURITY DEFINER` functions
(`nearby_shelters`, `reserve_bed`, `cancel_reservation`, `get_reservation`,
`report_outcome`). Anon has no access to any base table — RLS denies it, and
`scripts/` aside, the invariants (one hold per device, never below zero beds,
only within 10 miles of the phone) live in `reserve_bed` under a row lock, not
in the client.

Seekers only see shelters within 10 miles, and never the demo shelters (names
ending "(demo)"). To try the demo from anywhere, tap the **⋯** next to "Shelter
staff sign in" and type `test`. Test mode shows only demo shelters. The password
just prevents accidental taps; the server lets test mode reach nothing real.

## Demo scope

Location needs a **secure context**: it works on `127.0.0.1`/`localhost` and on
HTTPS, but the browser silently blocks it if you open the app over a plain-http
LAN address like `http://172.20.10.7:3210`.

Made-up demo shelters pinned around Bloomington; bed counts are sample data. No SMS
on this branch, no HMIS integration, no multi-night stays, no waitlists. Admin notification is
in-app realtime plus a browser notification.

## Phone app (iOS + Android)

`mobile/` is the same product as a native app (Expo SDK 58, React Native 0.88).
It shares `packages/core` with the website and calls the same Supabase RPCs.
Seekers hold beds with no account; staff sign in and get a push the moment a
bed is held. Shelter sign-up and approvals stay on the website.

```bash
cp mobile/.env.example mobile/.env.local      # point at local Supabase + the website
cd mobile
npx expo run:ios                              # or: npx expo run:android
```

The Android emulator reaches your computer at `10.0.2.2`; the app rewrites
`127.0.0.1` for you in development.

**Checks**

```bash
psql "postgresql://postgres:postgres@127.0.0.1:55422/postgres" -v ON_ERROR_STOP=1 -f supabase/tests/push_on_hold.sql
cd mobile && npx tsc --noEmit && npx expo lint
# app installed + Metro running; reset the local db first so old holds don't collide
maestro test .maestro/staff-dashboard.yaml    # seeker holds a bed, staff check them in
maestro test .maestro/seeker-extras.yaml      # release, report, search, change bed type
maestro test -e ANON=<local anon key> .maestro/seeker-no-show.yaml
psql <local db> -f .maestro/setup-disposable-staff.sql && maestro test .maestro/staff-extras.yaml
```

**Before the first store build** (owner's accounts — not in the repo):

1. `npx eas-cli@latest init` — creates the EAS project; put its id in `EAS_PROJECT_ID`. Push tokens need it.
2. Apple Developer (organization) + Google Play Console (organization) accounts.
3. Firebase project → FCM V1 key uploaded with `eas credentials` (Android push). APNs is generated by `eas build`.
4. Google Maps SDK for Android key → `GOOGLE_MAPS_ANDROID_KEY` as an EAS env var. Without it Android shows the shelter list with no map.
5. Production `EXPO_PUBLIC_SUPABASE_URL`, `EXPO_PUBLIC_SUPABASE_ANON_KEY`, `EXPO_PUBLIC_WEB_URL` as EAS env vars.
6. `supabase db push` so the hosted database has the app's migrations: `20261020000000_mobile_push.sql` (staff push) and `20261021000000_delete_account_password.sql` (Delete account).
7. Store listings: privacy policy is `<website>/privacy`; give App Review a demo staff login.

Then `eas build --profile production --platform all --auto-submit`.

## License

MIT. See [`LICENSE`](LICENSE).
