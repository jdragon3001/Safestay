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

/** Hex, because the Leaflet markers are drawn outside of Tailwind's reach. */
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

const DEVICE_KEY = "safestay.device";
export const PROFILE_KEY = "safestay.kind";
export const HOLD_KEY = "safestay.hold";
const GEO_KEY = "safestay.geo";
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
 * Whether the seeker wants us to use their location. Onboarding only runs once,
 * so this has to be remembered — otherwise a returning visitor is never asked
 * for location again and the map silently loses every distance.
 */
export const wantsLocation = () => localStorage.getItem(GEO_KEY) !== "off";
export const setWantsLocation = (on: boolean) =>
  localStorage.setItem(GEO_KEY, on ? "on" : "off");

/** Resolves to null rather than throwing: no location is a normal state here. */
export function locate(): Promise<Coords | null> {
  if (typeof window === "undefined" || !navigator.geolocation || !window.isSecureContext) {
    return Promise.resolve(null);
  }
  return new Promise((resolve) =>
    navigator.geolocation.getCurrentPosition(
      (p) => resolve({ lat: p.coords.latitude, lng: p.coords.longitude }),
      () => resolve(null),
      { timeout: 8000, maximumAge: 60_000 },
    ),
  );
}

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
