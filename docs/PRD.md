# SafeStay — PRD

## 1. Problem

At 4pm a person needs a bed tonight. Today they call shelters one by one and get
"we're full" after walking there. Shelter staff track beds on a whiteboard, so
nobody outside the building knows the count.

SafeStay is a public map of tonight's beds, updated by the shelters themselves,
with a 30-minute hold so walking there is not a gamble.

Many of the people who need it do not have a smartphone, or have one with no
data left. So the same beds are reachable three ways: the map app, a plain
no-JavaScript site for basic phones, and SMS.

## 2. Users

**Seeker** (person needing a bed). No account, ever. Opens the site, picks a
gender/household category once, allows location, sees a map. Green = a bed for
*them* is free right now. One tap holds it for 30 minutes.

**Seeker on a basic phone.** Same person, different device: a keypad phone
with a small browser, or no browser at all. Uses `/lite` (links and one form,
no JavaScript) or texts the SafeStay number. Same beds, same 30-minute hold,
same "give your name at the door".

**Shelter admin** (staff). Has an account. Sets bed capacity per type, marks
beds occupied as people check in, sees incoming reservations with a countdown,
marks them arrived or no-show.

## 3. Scope decisions (made, not asked)

| Decision | Choice | Why |
| --- | --- | --- |
| Bed categories | `male`, `female`, `family` | Matches how shelters actually allocate. Family = a household unit, counted as one "bed". |
| Seeker identity | none — a localStorage device id | Lowest friction. A phone-number field would gate the whole product. |
| Reservation proof | the guest's first name | A code lives only on the phone; a dead battery or a closed private tab and the person cannot claim the bed they were promised. A name travels with the person, and staff can look it up. |
| Hold length | 30 minutes, non-renewable, one active per device | Long enough to walk; short enough that a no-show frees the bed. |
| Expiry mechanism | computed (`expires_at > now()`), no cron | A row that has expired is simply not counted. Nothing to run, nothing to break. |
| Admin notification | in-app realtime + browser Notification API | Staff are at a desk with the dashboard open. |
| Channels | one booking function, three front ends | The web app, `/lite` and SMS all call `reserve_bed`. A channel is only a different `device_id` prefix, so no channel can double-book another. |
| Basic-phone site | raw HTML from route handlers, not React | Opera Mini and KaiOS cannot run the app bundle or its CSS. A `/lite` page is ~2 KB with no script, font or stylesheet request. |
| Deadline without a screen | "be there by 6:42 PM" | A countdown needs JavaScript and a lit screen. A clock time survives a dead battery. |
| SMS grammar | stateless: `M`, then `M1 SAM` | No conversation state to expire. A reply sent an hour later still means the same thing. |
| SMS identity | keyed hash of the phone number | Replies ride back on the webhook response, so the number never needs storing. |
| SMS wording | plain ASCII, `X` to release | One em dash turns a 160-character text into 70-character segments. `CANCEL`, `STOP`, `HELP` are swallowed by carriers. |
| SMS vendor | Twilio-format webhook | Signed requests, TwiML replies, no SDK dependency. |
| Auth | Supabase email + password | Shelters are a handful of known accounts. |
| Geo | browser geolocation, straight-line distance | No routing API. Distance is a sort key, not a promise. |
| Map | Leaflet + CARTO tiles | No API key, works offline-ish, already proven in the mockup. |
| Backend | local Supabase (Docker) | Postgres + auth + realtime + RLS in one. |

Out of scope for the demo: outbound texts (expiry reminders, "a bed opened
up"), a basic-phone version of the staff dashboard, payments, case management,
HMIS/ServicePoint integration, multi-night stays, waitlists.

## 4. Data model

```
shelters      id, name, address, lat, lng, phone, checkin_time, notes, is_active,
              sms_code, short_name               -- keypad number + ASCII name for texts
shelter_admins shelter_id, user_id                 -- who may edit which shelter
bed_types     shelter_id, kind(male|female|family), total, occupied
reservations  id, shelter_id, kind, guest_name, device_id, status, expires_at, created_at,
              via(web|lite|sms)                  -- generated from the device_id prefix
```

`available(shelter, kind) = total - occupied - count(active reservations)`

A reservation is **active** when `status='held' AND expires_at > now()`.
Terminal statuses: `arrived`, `cancelled`, `expired` (only ever set explicitly;
an untouched expired hold just stops counting).

Exposed to the public through one view, `public_shelters`, so anon clients never
touch base tables.

## 5. Rules

1. A device may hold at most one active reservation across all shelters.
2. A bed can only be held if `available > 0` at the instant of the insert —
   enforced inside a `SECURITY DEFINER` function, not in the client.
3. `occupied` may never exceed `total`.
4. Anon may read the public view and call `reserve_bed` / `cancel_reservation` /
   `get_reservation` / `active_hold`. Nothing else.
5. An admin may read and write only rows belonging to a shelter they are linked
   to in `shelter_admins`.
6. A "device" is a browser (localStorage id), a basic-phone browser (cookie id)
   or a phone number (hashed). Rule 1 applies to each alike.
7. The SMS webhook acts only on requests carrying a valid Twilio signature.

## 6. Screens

**Seeker**
- `/` — first run: two questions (who's staying, allow location). Stored locally.
- `/` — map + list. Colour by *their* category: green available, amber ≤2 left,
  red full, grey no data. Sorted by distance.
- Shelter sheet — beds free, check-in time, walk distance, first name, Reserve /
  Call / Directions.
- Hold ticket — the name to give at the door, live countdown, address, directions, cancel.

**Seeker, basic phone** (`/lite`, no JavaScript)
- `/lite` — who is staying? Three links, reachable with keys 1-3.
- `/lite?kind=…` — list with "12 free" / "FULL" in words, not only colour, and
  the time the count was taken.
- `/lite?kind=…&s=N` — one shelter and a single field: first name.
- Ticket — name, "be there by" time, address, phone, release button.

**Seeker, SMS**

| They text | They get |
| --- | --- |
| `BEDS` (or anything unrecognised) | the menu |
| `M` / `W` / `F` | free beds for men / women / families, each with a code |
| `M1 SAM` | a 30-minute hold at shelter 1 under "Sam", with address and deadline |
| `S` | where their bed is and by when |
| `X` | the bed is released |

**Admin**
- `/admin/login`
- `/admin` — three capacity cards (male/female/family) with ±, an occupied
  counter, and a live list of incoming holds with countdowns and
  Arrived / No-show buttons.

## 7. Done means

- Two browsers, side by side. Seeker reserves; the hold appears on the admin
  dashboard within a second and the public count drops by one.
- Admin taps Arrived; the hold clears and `occupied` rises.
- A hold left alone stops counting after 30 minutes with nothing running.
- Reserving a bed that just went to zero fails with a clear message, not a
  negative number.
- Works on a phone-sized screen.
- With JavaScript switched off, `/lite` can find, hold and release a bed.
- A text of `M1 SAM` appears on the admin dashboard marked "booked by text",
  and the web count drops by one.
