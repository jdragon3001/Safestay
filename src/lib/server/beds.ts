/**
 * Server-side access to beds, shared by the SMS webhook and the basic-phone
 * site. Both go through the same anon-level surface the web app uses — the
 * `public_shelters` view and the `reserve_bed` family of functions — so no
 * channel can do anything the others cannot, and none needs a secret key.
 */
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import type { BedKind, Hold, Shelter } from "@/lib/safestay";

export type Listing = Shelter & { sms_code: number; short_name: string };
export type ActiveHold = Hold & { short_name: string };

export type HoldResult =
  | { ok: true; hold: ActiveHold }
  | { ok: false; reason: "have_hold" | "taken" | "not_offered" | "bad_name" | "error" };

let client: SupabaseClient | null = null;

// Created on first use, so a build without env vars still succeeds.
function db(): SupabaseClient {
  if (!client) {
    const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
    if (!url || !key) throw new Error("Supabase env vars are not set");
    client = createClient(url, key, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
  }
  return client;
}

export const KINDS: BedKind[] = ["male", "female", "family"];

/** Every shelter offering this bed type, in keypad-code order so lists never reshuffle. */
export async function listBeds(kind: BedKind): Promise<Listing[]> {
  const { data, error } = await db()
    .from("public_shelters")
    .select("*")
    .eq("kind", kind)
    .order("sms_code");
  if (error) throw new Error(error.message);
  return (data ?? []) as Listing[];
}

export async function activeHold(device: string): Promise<ActiveHold | null> {
  const { data, error } = await db().rpc("active_hold", { p_device: device });
  if (error) throw new Error(error.message);
  return ((data ?? []) as ActiveHold[])[0] ?? null;
}

// reserve_bed raises with these SQLSTATEs; see the migrations.
const REASONS: Record<string, "have_hold" | "taken" | "not_offered" | "bad_name"> = {
  P0001: "have_hold",
  P0002: "not_offered",
  P0003: "taken",
  "22023": "bad_name",
};

export async function holdBed(
  shelterId: string,
  kind: BedKind,
  device: string,
  name: string,
): Promise<HoldResult> {
  const { error } = await db().rpc("reserve_bed", {
    p_shelter: shelterId,
    p_kind: kind,
    p_device: device,
    p_name: name,
  });
  if (error) return { ok: false, reason: REASONS[error.code ?? ""] ?? "error" };
  const hold = await activeHold(device);
  return hold ? { ok: true, hold } : { ok: false, reason: "error" };
}

/** Gives the bed back. Returns the hold that was released, or null if there was none. */
export async function releaseHold(device: string): Promise<ActiveHold | null> {
  const hold = await activeHold(device);
  if (!hold) return null;
  const { error } = await db().rpc("cancel_reservation", { p_id: hold.id, p_device: device });
  if (error) throw new Error(error.message);
  return hold;
}

/** A first name as typed on a keypad: trimmed, single-spaced, SAM becomes Sam. */
export function cleanName(raw: string): string {
  const name = raw
    .replace(/\p{Cc}/gu, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 40);
  if (name.length > 1 && name === name.toUpperCase()) {
    return name.toLowerCase().replace(/(^|[\s-])(\p{L})/gu, (_, sep, ch) => sep + ch.toUpperCase());
  }
  return name;
}

const CLOCK = new Intl.DateTimeFormat("en-US", {
  timeZone: "America/Indiana/Indianapolis",
  hour: "numeric",
  minute: "2-digit",
});

/**
 * Bloomington wall-clock time, e.g. "6:42 PM". Without JavaScript or a screen
 * there is no countdown, so the deadline is given as a time to arrive by.
 * Intl may emit a narrow no-break space before "PM"; that one character would
 * push a text message out of the 160-character encoding, so it is flattened.
 */
export function clock(at: string | Date): string {
  return CLOCK.format(new Date(at)).replace(/\s/g, " ");
}

/** "101 Demo St, Bloomington, IN" -> "101 Demo St". Everyone here is in Bloomington. */
export function street(address: string): string {
  return address.replace(/,\s*Bloomington.*$/i, "");
}
