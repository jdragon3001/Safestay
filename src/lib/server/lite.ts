/**
 * /lite: SafeStay for phones whose browser cannot run the main site (flip
 * phones, KaiOS, Opera Mini, very old smartphones). Plain HTML built from
 * strings, no JavaScript, a few kilobytes a page.
 *
 * It uses exactly what the main site uses — nearby_shelters, reserve_bed,
 * get_reservation, cancel_reservation, report_outcome — with the public anon
 * key, so it can do nothing the main site cannot. The one difference: with no
 * GPS, the 10-mile search is centred on a ZIP code the person types.
 */
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import {
  helpLine,
  KIND_LABEL,
  milesBetween,
  telHref,
  type BedKind,
  type Coords,
  type Hold,
  type Shelter,
} from "@safestay/core";
import { ZIP_CENTERS } from "./zips";

// ---------------------------------------------------------------- data

let client: SupabaseClient | null = null;

// Created on first use, so a build without env vars still succeeds.
export function db(): SupabaseClient {
  if (!client) {
    const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
    if (!url || !key) throw new Error("Supabase env vars are not set");
    client = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
  }
  return client;
}

export const KINDS: BedKind[] = ["male", "female", "family"];
const PLURAL: Record<BedKind, string> = { male: "Men's beds", female: "Women's beds", family: "Family rooms" };
export const isKind = (k: unknown): k is BedKind => KINDS.includes(k as BedKind);
export const isUuid = (s: unknown): s is string =>
  typeof s === "string" && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(s);

let zipMap: Map<string, Coords> | null = null;

export function zipCoords(zip: string): Coords | null {
  if (!/^\d{5}$/.test(zip)) return null;
  if (!zipMap) {
    zipMap = new Map();
    for (const row of ZIP_CENTERS.split(";")) {
      const [z, lat, lng] = row.split(",");
      zipMap.set(z, { lat: Number(lat), lng: Number(lng) });
    }
  }
  return zipMap.get(zip) ?? null;
}

/** Same call and same sort as the main site: somewhere with room first, then closest. */
export async function listShelters(kind: BedKind, at: Coords | null, test: boolean): Promise<Shelter[]> {
  const { data, error } = await db().rpc("nearby_shelters", {
    p_kind: kind,
    p_lat: at?.lat ?? null,
    p_lng: at?.lng ?? null,
    p_test: test,
  });
  if (error) throw new Error(error.message);
  const rows = ((data as Shelter[]) ?? []).map((s) => ({ ...s, accepting: s.accepting ?? true }));
  const room = (s: Shelter) => (s.available > 0 ? 0 : 1);
  return rows.sort(
    (a, b) =>
      room(a) - room(b) ||
      (at ? milesBetween(at, a) - milesBetween(at, b) : b.available - a.available),
  );
}

export async function getHold(id: string, device: string): Promise<Hold | null> {
  const { data, error } = await db().rpc("get_reservation", { p_id: id, p_device: device });
  if (error) throw new Error(error.message);
  return ((data as Hold[]) ?? [])[0] ?? null;
}

// --------------------------------------------------------------- cookies

export type Visitor = { device: string | null; holdId: string | null; test: boolean };

function cookie(request: Request, name: string): string | null {
  for (const part of (request.headers.get("cookie") ?? "").split(";")) {
    const [k, ...v] = part.trim().split("=");
    if (k === name) return decodeURIComponent(v.join("="));
  }
  return null;
}

export function visitor(request: Request): Visitor {
  const device = cookie(request, "ss_device");
  const holdId = cookie(request, "ss_hold");
  return {
    device: device && /^lite:[0-9a-f-]{36}$/.test(device) ? device : null,
    holdId: isUuid(holdId) ? holdId : null,
    // Set by the main site when test mode is switched on (src/lib/safestay.ts).
    test: cookie(request, "ss_test") === "1",
  };
}

export const newDevice = () => `lite:${crypto.randomUUID()}`;

export function setCookie(request: Request, name: string, value: string, maxAge: number): string {
  const https =
    request.headers.get("x-forwarded-proto") === "https" || request.url.startsWith("https:");
  return `${name}=${value}; Path=/; Max-Age=${maxAge}; HttpOnly; SameSite=Lax${https ? "; Secure" : ""}`;
}

// ------------------------------------------------------------------ html

export const esc = (s: unknown) =>
  String(s ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");

const CSS =
  "body{font-family:sans-serif;margin:8px;color:#000;background:#fff;max-width:40em}" +
  "h1{font-size:1.25em;margin:0 0 8px}h2{font-size:1em;margin:0}p{margin:6px 0}a{color:#00c}" +
  ".row{border-top:1px solid #999;padding:8px 0}" +
  ".ok{color:#060;font-weight:bold}.no{color:#900;font-weight:bold}" +
  ".box{border:2px solid #000;padding:8px;margin:8px 0}.big{font-size:1.4em;font-weight:bold}" +
  ".test{background:#fe9;padding:6px}" +
  "input,button{font-size:1em;padding:8px;margin:4px 0;width:100%;box-sizing:border-box}" +
  ".foot{border-top:1px solid #999;margin-top:12px;padding-top:8px;font-size:.9em}";

export function page(
  title: string,
  body: string,
  opts: { status?: number; cookies?: string[]; help?: string; test?: boolean } = {},
): Response {
  const html =
    '<!DOCTYPE html><html lang="en"><head><meta charset="utf-8">' +
    '<meta name="viewport" content="width=device-width, initial-scale=1">' +
    `<title>${esc(title)} - SafeStay</title><style>${CSS}</style></head><body>` +
    (opts.test ? '<p class="test">Test mode: demo shelters only. Turn it off on the main site.</p>' : "") +
    body +
    `<div class="foot"><p>${esc(opts.help ?? helpLine(null))}</p>` +
    '<p><a href="/lite">SafeStay home</a></p></div></body></html>';
  const headers = new Headers({
    "Content-Type": "text/html; charset=utf-8",
    // Bed counts go stale in minutes; never let a proxy or the phone reuse a page.
    "Cache-Control": "no-store",
  });
  for (const c of opts.cookies ?? []) headers.append("Set-Cookie", c);
  return new Response(html, { status: opts.status ?? 200, headers });
}

const free = (s: Shelter) =>
  s.available > 0
    ? `<span class="ok">${s.available} ${s.available === 1 ? "bed" : "beds"} free</span>`
    : `<span class="no">${s.accepting ? "FULL" : "CLOSED"}</span>`;

const q = (params: Record<string, string | undefined>) =>
  "/lite?" +
  Object.entries(params)
    .filter(([, v]) => v)
    .map(([k, v]) => `${k}=${encodeURIComponent(v!)}`)
    .join("&amp;");

// accesskey lets a keypad phone jump to a choice by pressing its digit.
export function menuBody(zip: string | undefined): string {
  return (
    "<h1>SafeStay</h1>" +
    "<p>Find a free shelter bed tonight and hold it for 30 minutes. Free, no account.</p>" +
    "<p><b>Who is staying?</b></p>" +
    KINDS.map(
      (k, i) =>
        `<p class="row">${i + 1}. <a accesskey="${i + 1}" href="${q({ kind: k, zip })}">${PLURAL[k]}</a></p>`,
    ).join("")
  );
}

export function zipBody(kind: BedKind, error?: string): string {
  return (
    `<h1>${PLURAL[kind]}</h1>` +
    (error ? `<p class="box no">${esc(error)}</p>` : "") +
    '<form method="get" action="/lite">' +
    `<input type="hidden" name="kind" value="${kind}">` +
    '<p><label for="zip">Your ZIP code, to find shelters within 10 miles:</label></p>' +
    '<input id="zip" name="zip" type="text" inputmode="numeric" pattern="[0-9]{5}" maxlength="5" required>' +
    '<button type="submit">Find beds</button></form>' +
    '<p><a href="/lite">Change who is staying</a></p>'
  );
}

export function listBody(kind: BedKind, zip: string | undefined, rows: Shelter[], help: string): string {
  const items = rows
    .map(
      (s) =>
        '<div class="row">' +
        `<h2><a href="${q({ kind, zip, s: s.id })}">${esc(s.name)}</a></h2>` +
        `<p>${free(s)}${s.checkin_time ? ` - check-in ${esc(s.checkin_time)}` : ""}</p>` +
        `<p>${esc(s.address)}</p>` +
        (s.phone ? `<p><a href="${esc(telHref(s.phone))}">Call ${esc(s.phone)}</a></p>` : "") +
        "</div>",
    )
    .join("");
  return (
    `<h1>${PLURAL[kind]}${zip ? ` near ${esc(zip)}` : ""}</h1>` +
    // No live updates without JavaScript, so offer a fresh count.
    `<p><a href="${q({ kind, zip })}">Refresh the bed counts</a></p>` +
    (items || `<p class="row">No shelters within 10 miles for this bed type. ${esc(help)}</p>`) +
    `<p class="row"><a href="${q({ zip })}">Change who is staying</a>` +
    (zip ? ` | <a href="${q({ kind })}">Change ZIP code</a>` : "") +
    "</p>"
  );
}

export function shelterBody(kind: BedKind, zip: string | undefined, s: Shelter, error?: string): string {
  const form =
    s.available > 0
      ? '<form method="post" action="/lite">' +
        '<input type="hidden" name="action" value="hold">' +
        `<input type="hidden" name="kind" value="${kind}">` +
        `<input type="hidden" name="zip" value="${esc(zip ?? "")}">` +
        `<input type="hidden" name="shelter" value="${esc(s.id)}">` +
        '<p><label for="name">First name, so staff can find your bed:</label></p>' +
        '<input id="name" name="name" type="text" maxlength="40" autocomplete="given-name" required>' +
        '<button type="submit">Hold a bed for 30 minutes</button></form>'
      : `<p>${s.accepting ? "No beds here right now. Call - they sometimes free up." : "This shelter is closed to new people right now."}</p>`;
  return (
    `<h1>${esc(s.name)}</h1>` +
    (error ? `<p class="box no">${esc(error)}</p>` : "") +
    `<p>${esc(KIND_LABEL[kind])}: ${free(s)}</p>` +
    `<p>${esc(s.address)}</p>` +
    (s.checkin_time ? `<p>Check-in from ${esc(s.checkin_time)}</p>` : "") +
    (s.notes ? `<p>${esc(s.notes)}</p>` : "") +
    form +
    (s.phone ? `<p><a href="${esc(telHref(s.phone))}">Call ${esc(s.phone)}</a></p>` : "") +
    `<p><a href="${q({ kind, zip })}">Back to the list</a></p>`
  );
}

export function ticketBody(h: Hold): string {
  const mins = Math.max(1, Math.ceil((new Date(h.expires_at).getTime() - Date.now()) / 60_000));
  return (
    "<h1>Your bed is held</h1>" +
    '<div class="box">' +
    `<p>Name to give at the door:</p><p class="big">${esc(h.guest_name)}</p>` +
    // A countdown needs JavaScript and a clock time needs the right time zone;
    // minutes left, with a way to recount, needs neither.
    `<p>Time left to get there:</p><p class="big">about ${mins} min</p>` +
    '<p><a href="/lite">Check time left</a></p>' +
    "</div>" +
    `<p><b>${esc(h.shelter_name)}</b><br>${esc(h.shelter_address)}<br>${esc(KIND_LABEL[h.kind])}</p>` +
    (h.shelter_phone
      ? `<p><a href="${esc(telHref(h.shelter_phone))}">Call ${esc(h.shelter_phone)}</a></p>`
      : "") +
    "<p>You do not need this page at the door. Your name is enough.</p>" +
    '<form method="post" action="/lite"><input type="hidden" name="action" value="release">' +
    "<button type=\"submit\">I can't make it - give my bed to someone else</button></form>"
  );
}

/** After the 30 minutes, the same question the main site asks. */
export function outcomeBody(h: Hold): string {
  const btn = (value: string, label: string) =>
    '<form method="post" action="/lite"><input type="hidden" name="action" value="outcome">' +
    `<input type="hidden" name="got" value="${value}"><button type="submit">${label}</button></form>`;
  return (
    "<h1>Your hold has ended</h1>" +
    `<p><b>Did you get your bed at ${esc(h.shelter_name)}?</b></p>` +
    "<p>Your answer helps us keep shelters honest about their beds.</p>" +
    btn("yes", "Yes, I got a bed") +
    btn("no", "No, there was no bed") +
    btn("skip", "I didn't go")
  );
}
