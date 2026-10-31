import { CHICAGO, COOK_COUNTY } from "./boundaries";

export type BedKind = "male" | "female" | "family";

export type Shelter = {
  id: string;
  name: string;
  address: string;
  lat: number;
  lng: number;
  phone: string | null;
  checkin_time: string | null;
  notes: string | null;
  kind: BedKind;
  total: number;
  available: number;
  /** False when staff have switched intake off; `available` is then 0. */
  accepting: boolean;
};

export type Hold = {
  id: string;
  guest_name: string;
  expires_at: string;
  status: "held" | "arrived" | "cancelled" | "expired";
  kind: BedKind;
  shelter_name: string;
  shelter_address: string;
  shelter_phone: string | null;
  lat: number;
  lng: number;
};

export const KIND_LABEL: Record<BedKind, string> = {
  male: "Men's bed",
  female: "Women's bed",
  family: "Family room",
};

/** Availability drives every colour in the product, so it is decided once here. */
export type Level = "open" | "few" | "full";

export function levelOf(available: number): Level {
  if (available <= 0) return "full";
  if (available <= 2) return "few";
  return "open";
}

export const LEVEL_TEXT: Record<Level, string> = {
  open: "Beds available",
  few: "Only a few left",
  full: "Full tonight",
};

/** Hex, because map markers are drawn outside of Tailwind's reach. */
export const LEVEL_HEX: Record<Level, string> = {
  open: "#0a7f3d",
  few: "#a86400",
  full: "#b3362b",
};

export type Coords = { lat: number; lng: number };

/** Straight-line miles. A sort key and a rough sense of "how far", not a route. */
export function milesBetween(a: Coords, b: Coords): number {
  const toRad = (d: number) => (d * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 3958.8 * 2 * Math.asin(Math.sqrt(h));
}

export function formatMiles(mi: number): string {
  return mi < 0.2 ? "a few steps" : `${mi.toFixed(1)} mi`;
}

/** Walking at ~3 mph — the number that decides whether 30 minutes is enough. */
export function walkMinutes(mi: number): number {
  return Math.max(1, Math.round((mi / 3) * 60));
}

export function directionsHref(lat: number, lng: number): string {
  return `https://www.google.com/maps/dir/?api=1&destination=${lat},${lng}&travelmode=walking`;
}

export function telHref(phone: string | null): string {
  return `tel:${String(phone ?? "").replace(/[^\d+]/g, "")}`;
}

function inside(rings: [number, number][][], { lat, lng }: Coords): boolean {
  let hit = false;
  for (const r of rings)
    for (let i = 0, j = r.length - 1; i < r.length; j = i++)
      if (r[i][1] > lat !== r[j][1] > lat &&
          lng < ((r[j][0] - r[i][0]) * (lat - r[i][1])) / (r[j][1] - r[i][1]) + r[i][0])
        hit = !hit;
  return hit;
}

// Checked on the phone, never sent anywhere — the privacy page promises location stays local.
// Sources (Oct 2026): Chicago shelter placement runs through 311 (DFSS Mobile Crisis Response &
// Shelter Referral, 24/7); suburban Cook's homeless front door is Entry Point (Alliance to End
// Homelessness in Suburban Cook County). 211 is the right default elsewhere in the US.
// ponytail: add a region here when we launch somewhere whose shelter line isn't 211.
export function helpLine(me: Coords | null): string {
  if (me && inside(CHICAGO, me)) return "Call 311 and ask for emergency shelter.";
  if (me && inside(COOK_COUNTY, me))
    return "Call Entry Point at 877-426-6515 (weekdays 8:30–4:30), or 211 any time.";
  return "Call 211 for help finding a bed.";
}

const DEVICE_KEY = "safestay.device";
export const PROFILE_KEY = "safestay.kind";
export const HOLD_KEY = "safestay.hold";
const TEST_KEY = "safestay.test";
const NAME_KEY = "safestay.name";

/** The whole of a seeker's identity: a random id in their own browser. */
export function deviceId(): string {
  let id = localStorage.getItem(DEVICE_KEY);
  if (!id) {
    id = crypto.randomUUID();
    localStorage.setItem(DEVICE_KEY, id);
  }
  return id;
}

export function readKind(): BedKind | null {
  const v = localStorage.getItem(PROFILE_KEY);
  return v === "male" || v === "female" || v === "family" ? v : null;
}
export const saveKind = (k: BedKind) => localStorage.setItem(PROFILE_KEY, k);
export const clearKind = () => localStorage.removeItem(PROFILE_KEY);

/**
 * Test mode shows only the demo shelters, from anywhere, so the owner can try
 * every flow far from Bloomington. The password only stops accidental taps: it
 * ships in the app, and the server lets test mode reach nothing real.
 */
export const TEST_PASSWORD = "test";
export const isTestMode = () => localStorage.getItem(TEST_KEY) === "on";
export const setTestMode = (on: boolean) =>
  on ? localStorage.setItem(TEST_KEY, "on") : localStorage.removeItem(TEST_KEY);

/** First name only — enough for staff to find the bed, and nothing more. */
export const readName = () => localStorage.getItem(NAME_KEY) ?? "";
export const saveName = (n: string) => localStorage.setItem(NAME_KEY, n.trim().slice(0, 40));

export const readHoldId = () => localStorage.getItem(HOLD_KEY);
export const saveHoldId = (id: string) => localStorage.setItem(HOLD_KEY, id);
export const clearHoldId = () => localStorage.removeItem(HOLD_KEY);

export function countdown(expiresAt: string, now: number = Date.now()) {
  const ms = new Date(expiresAt).getTime() - now;
  const secs = Math.max(0, Math.floor(ms / 1000));
  return {
    expired: ms <= 0,
    secs,
    label: `${Math.floor(secs / 60)}:${String(secs % 60).padStart(2, "0")}`,
  };
}
