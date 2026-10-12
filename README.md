# SafeStay

A public map of tonight's open shelter beds, updated by the shelters themselves,
with a 30-minute hold so walking there is not a gamble.

- **Seeker** (`/`) — no account. One question (who's staying), then a map. Green
  means a bed for *them* is free right now. One tap holds it for 30 minutes
  under their first name, which they give at the door.
- **Shelter admin** (`/admin`) — sets capacity, marks beds filled, and sees
  incoming holds arrive live with a countdown and Arrived / No-show.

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

Everything the public can do goes through three `SECURITY DEFINER` functions
(`reserve_bed`, `cancel_reservation`, `get_reservation`) and one read-only view
(`public_shelters`). Anon has no access to any base table — RLS denies it, and
`scripts/` aside, the invariants (one hold per device, never below zero beds)
live in `reserve_bed` under a row lock, not in the client.

## Demo scope

Location needs a **secure context**: it works on `127.0.0.1`/`localhost` and on
HTTPS, but the browser silently blocks it if you open the app over a plain-http
LAN address like `http://172.20.10.7:3210`.

Made-up demo shelters pinned around Bloomington; bed counts are sample data. No SMS,
no HMIS integration, no multi-night stays, no waitlists. Admin notification is
in-app realtime plus a browser notification.
