# SafeStay — PRD

## 1. Problem

At 4pm a person needs a bed tonight. Today they call shelters one by one and get
"we're full" after walking there. Shelter staff track beds on a whiteboard, so
nobody outside the building knows the count.

SafeStay is a public map of tonight's beds, updated by the shelters themselves,
with a 30-minute hold so walking there is not a gamble.

## 2. Users

**Seeker** (person needing a bed). No account, ever. Opens the site, picks a
gender/household category once, allows location, sees a map. Green = a bed for
*them* is free right now. One tap holds it for 30 minutes.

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
| Admin notification | in-app realtime + browser Notification API | No SMS/email vendor for a demo. |
| Auth | Supabase email + password | Shelters are a handful of known accounts. |
| Geo | browser geolocation, straight-line distance | No routing API. Distance is a sort key, not a promise. |
| Map | Leaflet + CARTO tiles | No API key, works offline-ish, already proven in the mockup. |
| Backend | local Supabase (Docker) | Postgres + auth + realtime + RLS in one. |

Out of scope for the demo: SMS, payments, case management, HMIS/ServicePoint
integration, multi-night stays, waitlists.

## 4. Data model

```
shelters      id, name, address, lat, lng, phone, checkin_time, notes, is_active
shelter_admins shelter_id, user_id                 -- who may edit which shelter
bed_types     shelter_id, kind(male|female|family), total, occupied
reservations  id, shelter_id, kind, guest_name, device_id, status, expires_at, created_at
```

`available(shelter, kind) = total - occupied - count(active reservations)`

A reservation is **active** when `status='held' AND expires_at > now()`.
Terminal statuses: `arrived`, `cancelled`, `expired` (only ever set explicitly;
an untouched expired hold just stops counting).

Exposed to the public through `nearby_shelters(kind, lat, lng)` — shelters
within 10 miles, never demo ones — so anon clients never touch base tables.

## 5. Rules

1. A device may hold at most one active reservation across all shelters.
2. A bed can only be held if `available > 0` at the instant of the insert —
   enforced inside a `SECURITY DEFINER` function, not in the client.
3. `occupied` may never exceed `total`.
4. Anon may read the public view and call `reserve_bed` / `cancel_reservation` /
   `get_reservation`. Nothing else.
5. An admin may read and write only rows belonging to a shelter they are linked
   to in `shelter_admins`.

## 6. Screens

**Seeker**
- `/` — first run: two questions (who's staying, allow location). Stored locally.
- `/` — map + list. Colour by *their* category: green available, amber ≤2 left,
  red full, grey no data. Sorted by distance.
- Shelter sheet — beds free, check-in time, walk distance, first name, Reserve /
  Call / Directions.
- Hold ticket — the name to give at the door, live countdown, address, directions, cancel.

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
