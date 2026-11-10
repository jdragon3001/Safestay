# SafeStay

A public map of tonight's open shelter beds, updated by the shelters themselves,
with a 30-minute hold so walking there is not a gamble.

- **Seeker** (`/`) — no account. One question (who's staying), then a map. Green
  means a bed for *them* is free right now. One tap holds it for 30 minutes
  under their first name, which they give at the door.
- **Basic phones** (`/lite`) — the same beds and holds as plain HTML: no
  JavaScript, no map, about 2 KB a page. Works in Opera Mini and on keypad phones.
- **SMS** (`POST /api/sms`) — text `BEDS` to see what is free, `M1 SAM` to hold
  a bed, `X` to give it back.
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

## Basic phones and SMS

Open http://127.0.0.1:3210/lite — or turn JavaScript off and load `/`.

SMS is a Twilio-format webhook. Locally, with no `TWILIO_AUTH_TOKEN` set, the
signature check is skipped so it can be driven with curl:

```bash
curl -s http://127.0.0.1:3210/api/sms -d From=+18125550100 -d Body=M
curl -s http://127.0.0.1:3210/api/sms -d From=+18125550100 --data-urlencode "Body=M1 SAM"
curl -s http://127.0.0.1:3210/api/sms -d From=+18125550100 -d Body=X
```

To connect a real number, set these and point the number's incoming-message
webhook at `https://<host>/api/sms`:

| Variable | Purpose |
| --- | --- |
| `TWILIO_AUTH_TOKEN` | Verifies each request is really from Twilio. Required in production — without it the endpoint answers 503. |
| `SMS_WEBHOOK_URL` | The exact public URL given to Twilio, if the app sits behind a proxy. |
| `SMS_HASH_SECRET` | Key for hashing phone numbers into device ids. Numbers are never stored. |
| `NEXT_PUBLIC_SMS_NUMBER` | The number to show people ("Text BEDS to …"). |

## Signing in as a shelter admin

Go to **http://127.0.0.1:3210/admin/login** — or tap "Shelter staff sign in" at
the bottom of the seeker's first screen.

## Demo logins

`shelter1@safestay.demo` … `shelter5@safestay.demo`, password `demo1234`.
One account per shelter, alphabetical — `shelter1` is Anchor House.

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

Everything the public can do — from the app, the basic-phone site or a text —
goes through four `SECURITY DEFINER` functions
(`reserve_bed`, `cancel_reservation`, `get_reservation`, `active_hold`) and one read-only view
(`public_shelters`). Anon has no access to any base table — RLS denies it, and
`scripts/` aside, the invariants (one hold per device, never below zero beds)
live in `reserve_bed` under a row lock, not in the client.

## Demo scope

Location needs a **secure context**: it works on `127.0.0.1`/`localhost` and on
HTTPS, but the browser silently blocks it if you open the app over a plain-http
LAN address like `http://172.20.10.7:3210`.

Real Bloomington shelters and addresses; bed counts are sample data. No
outbound texts, no HMIS integration, no multi-night stays, no waitlists. Admin notification is
in-app realtime plus a browser notification.
