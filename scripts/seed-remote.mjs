/**
 * Seed a hosted Supabase project with the demo shelters and staff logins.
 *
 *   node scripts/seed-remote.mjs
 *
 * Mirrors supabase/seed.sql, which only works locally: that file hand-inserts
 * rows into auth.users, and getting GoTrue's internal columns right by hand is
 * exactly the kind of thing that fails quietly. Here the accounts are created
 * through the Admin API instead, so Supabase owns its own tables.
 *
 * Reads NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SECRET_KEY from .env.local.
 * Safe to re-run: existing shelters and accounts are left alone.
 */
process.loadEnvFile(".env.local");

const URL_ = process.env.NEXT_PUBLIC_SUPABASE_URL;
const SECRET = process.env.SUPABASE_SECRET_KEY;
const PASSWORD = process.env.SEED_PASSWORD ?? "demo1234";

if (!URL_ || !SECRET) {
  throw new Error("Set NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SECRET_KEY in .env.local");
}
if (URL_.includes("127.0.0.1") || URL_.includes("localhost")) {
  throw new Error(`Refusing to run: ${URL_} is local. Use \`supabase db reset\` for that.`);
}

const say = (m) => process.stdout.write(m + "\n");

async function api(path, init = {}) {
  const res = await fetch(`${URL_}${path}`, {
    ...init,
    headers: {
      apikey: SECRET,
      Authorization: `Bearer ${SECRET}`,
      "Content-Type": "application/json",
      ...init.headers,
    },
  });
  const body = await res.text();
  if (!res.ok) throw new Error(`${init.method ?? "GET"} ${path} → ${res.status} ${body}`);
  return body ? JSON.parse(body) : null;
}

const rest = (p, init) => api(`/rest/v1${p}`, init);

// Real Bloomington shelters and addresses. Bed counts are sample values chosen
// to show every availability state. Kept in step with supabase/seed.sql.
const SHELTERS = [
  {
    id: "11111111-1111-1111-1111-111111111111",
    name: "Riverside Center for Men (demo)",
    address: "101 Demo St, Bloomington, IN",
    lat: 39.1682098, lng: -86.5563362, phone: "555-0101", checkin_time: "4:30 PM",
    notes: "Dinner served at 6 PM. Showers and laundry on site.", short_name: "Riverside",
    beds: [["male", 40, 28]],
  },
  {
    id: "22222222-2222-2222-2222-222222222222",
    name: "Family Haven (demo)",
    address: "202 Demo St, Bloomington, IN",
    lat: 39.1593384, lng: -86.5402826, phone: "555-0102", checkin_time: "5:00 PM",
    notes: "Private rooms for households with children.", short_name: "Family Haven",
    beds: [["family", 12, 11]],
  },
  {
    id: "33333333-3333-3333-3333-333333333333",
    name: "Maple Street Shelter (demo)",
    address: "303 Demo St, Bloomington, IN",
    lat: 39.1689148, lng: -86.5404898, phone: "555-0103", checkin_time: "6:00 PM",
    notes: "Adults. Evening meal included.", short_name: "Maple Street",
    beds: [["male", 20, 20], ["female", 14, 6]],
  },
  {
    id: "44444444-4444-4444-4444-444444444444",
    name: "Anchor House (demo)",
    address: "404 Demo St, Bloomington, IN",
    lat: 39.1611929, lng: -86.5354666, phone: "555-0104", checkin_time: "7:00 PM",
    notes: "Overnight beds plus day services, meals and showers.", short_name: "Anchor House",
    beds: [["male", 24, 10], ["female", 16, 4], ["family", 6, 2]],
  },
  {
    id: "55555555-5555-5555-5555-555555555555",
    name: "Winter Overflow Shelter (demo)",
    address: "505 Demo St, Bloomington, IN",
    lat: 39.1569, lng: -86.5352, phone: "211", checkin_time: "8:00 PM",
    notes: "Seasonal overflow. Call 211 to confirm tonight's site.", short_name: "Winter Shelter",
    beds: [["male", 30, 12], ["female", 20, 9]],
  },
];

say(`Seeding ${URL_}\n`);

// 1. Shelters and their beds. Upserted, so re-running just refreshes the numbers.
await rest("/shelters", {
  method: "POST",
  headers: { Prefer: "resolution=merge-duplicates" },
  body: JSON.stringify(
    SHELTERS.map(({ beds, ...s }) => ({ ...s, is_active: true })),
  ),
});
await rest("/bed_types", {
  method: "POST",
  headers: { Prefer: "resolution=merge-duplicates" },
  body: JSON.stringify(
    SHELTERS.flatMap((s) =>
      s.beds.map(([kind, total, occupied]) => ({
        shelter_id: s.id, kind, total, occupied,
      })),
    ),
  ),
});
say(`  ${SHELTERS.length} shelters and their beds`);

// 2. One staff account per shelter, alphabetical, matching the login hint in the UI.
const ordered = [...SHELTERS].sort((a, b) => a.name.localeCompare(b.name));
const { users } = await api("/auth/v1/admin/users?per_page=200");
const existing = new Map(users.map((u) => [u.email, u.id]));

for (const [i, shelter] of ordered.entries()) {
  const email = `shelter${i + 1}@safestay.demo`;
  let userId = existing.get(email);

  if (userId) {
    say(`  ${email} — already exists`);
  } else {
    const user = await api("/auth/v1/admin/users", {
      method: "POST",
      body: JSON.stringify({
        email,
        password: PASSWORD,
        email_confirm: true,
        user_metadata: { shelter_name: shelter.name },
      }),
    });
    userId = user.id;
    say(`  ${email} — created`);
  }

  await rest("/shelter_admins", {
    method: "POST",
    headers: { Prefer: "resolution=merge-duplicates" },
    body: JSON.stringify({ shelter_id: shelter.id, user_id: userId }),
  });
}

const check = await rest("/public_shelters?select=name,kind,available");
say(`\nDone. ${check.length} bed listings are live.`);
say(`Sign in at /admin/login with shelter1@safestay.demo … shelter5@safestay.demo / ${PASSWORD}`);
