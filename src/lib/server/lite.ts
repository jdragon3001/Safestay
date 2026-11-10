/**
 * The basic-phone site: hand-written HTML, no JavaScript, no web fonts, no
 * stylesheet to download. A whole page is a couple of kilobytes, which matters
 * on a 2G connection and on prepaid data.
 *
 * It is built from strings rather than React on purpose. Anything rendered by
 * the framework ships the client runtime and the app's modern CSS, and the
 * browsers on feature phones (Opera Mini, KaiOS) choke on both. Plain links
 * and forms work everywhere, including with a D-pad.
 */
import { KIND_LABEL, telHref, type BedKind } from "@/lib/safestay";
import { clock, street, type ActiveHold, type Listing } from "@/lib/server/beds";

export const esc = (s: unknown) =>
  String(s ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");

const CSS =
  "body{font-family:sans-serif;margin:8px;color:#000;background:#fff}" +
  "h1{font-size:1.2em;margin:0 0 8px}h2{font-size:1em;margin:0}" +
  "p{margin:6px 0}a{color:#00c}" +
  ".row{border-top:1px solid #999;padding:8px 0}" +
  ".ok{color:#060;font-weight:bold}.no{color:#900;font-weight:bold}" +
  ".box{border:2px solid #000;padding:8px;margin:8px 0}" +
  ".big{font-size:1.4em;font-weight:bold}" +
  "input,button{font-size:1em;padding:8px;margin:4px 0;width:100%;box-sizing:border-box}" +
  ".foot{border-top:1px solid #999;margin-top:12px;padding-top:8px;font-size:.9em}";

const SMS_NUMBER = process.env.NEXT_PUBLIC_SMS_NUMBER;

export function page(title: string, body: string, init: ResponseInit = {}): Response {
  const sms = SMS_NUMBER
    ? `<p>No internet? Text BEDS to <a href="sms:${esc(SMS_NUMBER.replace(/[^\d+]/g, ""))}">${esc(SMS_NUMBER)}</a>.</p>`
    : "";
  const html =
    "<!DOCTYPE html>" +
    '<html lang="en"><head><meta charset="utf-8">' +
    '<meta name="viewport" content="width=device-width, initial-scale=1">' +
    `<title>${esc(title)} - SafeStay</title><style>${CSS}</style></head><body>` +
    body +
    `<div class="foot">${sms}<p>Need help now? Call <a href="tel:211">211</a>.</p>` +
    '<p><a href="/lite">SafeStay home</a></p></div>' +
    "</body></html>";
  const headers = new Headers(init.headers);
  headers.set("Content-Type", "text/html; charset=utf-8");
  // Bed counts go stale in minutes; never let a proxy or the phone reuse a page.
  headers.set("Cache-Control", "no-store");
  return new Response(html, { ...init, headers });
}

// accesskey lets a keypad phone jump straight to a choice by pressing its digit.
const MENU: { kind: BedKind; label: string }[] = [
  { kind: "male", label: "Men's beds" },
  { kind: "female", label: "Women's beds" },
  { kind: "family", label: "Family rooms" },
];

export function menuPage(): Response {
  const items = MENU.map(
    (m, i) =>
      `<p class="row">${i + 1}. <a accesskey="${i + 1}" href="/lite?kind=${m.kind}">${m.label}</a></p>`,
  ).join("");
  return page(
    "A bed tonight",
    "<h1>SafeStay Bloomington</h1>" +
      "<p>Find a free shelter bed tonight and hold it for 30 minutes. No account.</p>" +
      "<p><b>Who is staying?</b></p>" +
      items,
  );
}

const free = (n: number) =>
  n > 0 ? `<span class="ok">${n} free</span>` : '<span class="no">FULL</span>';

export function listPage(kind: BedKind, beds: Listing[]): Response {
  // Somewhere you can actually sleep comes first, as in the main app.
  const sorted = [...beds].sort(
    (a, b) => Number(b.available > 0) - Number(a.available > 0) || a.sms_code - b.sms_code,
  );
  const rows = sorted
    .map((b) => {
      const actions = [
        b.available > 0
          ? `<a href="/lite?kind=${kind}&amp;s=${b.sms_code}">Hold a bed here</a>`
          : "",
        b.phone ? `<a href="${esc(telHref(b.phone))}">Call ${esc(b.phone)}</a>` : "",
      ].filter(Boolean);
      return (
        '<div class="row">' +
        `<h2>${esc(b.name)}</h2>` +
        `<p>${free(b.available)}${b.checkin_time ? ` - check-in ${esc(b.checkin_time)}` : ""}</p>` +
        `<p>${esc(street(b.address))}</p>` +
        `<p>${actions.join(" | ")}</p>` +
        "</div>"
      );
    })
    .join("");
  return page(
    KIND_LABEL[kind],
    `<h1>${MENU.find((m) => m.kind === kind)!.label} tonight</h1>` +
      // No live updates without JavaScript, so say how old the numbers are.
      `<p>Counted at ${esc(clock(new Date()))}. <a href="/lite?kind=${kind}">Count again</a></p>` +
      (rows || '<p class="row">No shelters listed for this yet.</p>') +
      '<p class="row"><a href="/lite">Change who is staying</a></p>',
  );
}

export function shelterPage(kind: BedKind, b: Listing, error?: string): Response {
  const form =
    b.available > 0
      ? '<form method="post" action="/lite/hold">' +
        `<input type="hidden" name="kind" value="${kind}">` +
        `<input type="hidden" name="shelter" value="${esc(b.id)}">` +
        '<p><label for="name">Your first name, so staff can find your bed:</label></p>' +
        '<input id="name" name="name" type="text" maxlength="40" autocomplete="given-name" required>' +
        '<button type="submit">Hold a bed for 30 minutes</button>' +
        "</form>"
      : "<p>No beds here right now. Call - they sometimes free up.</p>";
  return page(
    b.name,
    `<h1>${esc(b.name)}</h1>` +
      (error ? `<p class="box no">${esc(error)}</p>` : "") +
      `<p>${KIND_LABEL[kind]}: ${free(b.available)}</p>` +
      `<p>${esc(b.address)}</p>` +
      (b.checkin_time ? `<p>Check-in from ${esc(b.checkin_time)}</p>` : "") +
      (b.notes ? `<p>${esc(b.notes)}</p>` : "") +
      form +
      (b.phone ? `<p><a href="${esc(telHref(b.phone))}">Call ${esc(b.phone)}</a></p>` : "") +
      `<p><a href="/lite?kind=${kind}">Back to the list</a></p>`,
    { status: error ? 409 : 200 },
  );
}

export function ticketPage(h: ActiveHold, init: ResponseInit = {}): Response {
  return page(
    "Your bed is held",
    "<h1>Your bed is held</h1>" +
      '<div class="box">' +
      `<p>Name to give at the door:</p><p class="big">${esc(h.guest_name)}</p>` +
      // A countdown needs JavaScript; a time to arrive by needs nothing.
      `<p>Be there by:</p><p class="big">${esc(clock(h.expires_at))}</p>` +
      "</div>" +
      `<p><b>${esc(h.shelter_name)}</b><br>${esc(h.shelter_address)}<br>${KIND_LABEL[h.kind]}</p>` +
      (h.shelter_phone
        ? `<p><a href="${esc(telHref(h.shelter_phone))}">Call ${esc(h.shelter_phone)}</a></p>`
        : "") +
      "<p>You do not need this page at the door. Your name is enough.</p>" +
      '<form method="post" action="/lite/release">' +
      "<button type=\"submit\">I can't make it - give my bed to someone else</button>" +
      "</form>",
    init,
  );
}

export function messagePage(title: string, message: string, status = 200): Response {
  return page(title, `<h1>${esc(title)}</h1><p>${esc(message)}</p>`, { status });
}

// ---- who is this? a random id in a cookie, same idea as the web app's localStorage ----

const COOKIE = "ss_device";

export function readDevice(request: Request): string | null {
  const match = /(?:^|;\s*)ss_device=(lite:[0-9a-f-]{36})(?:;|$)/.exec(
    request.headers.get("cookie") ?? "",
  );
  return match ? match[1] : null;
}

export function deviceCookie(request: Request, device: string): string {
  const https =
    request.headers.get("x-forwarded-proto") === "https" || request.url.startsWith("https:");
  return `${COOKIE}=${device}; Path=/; Max-Age=31536000; HttpOnly; SameSite=Lax${https ? "; Secure" : ""}`;
}

export const newDevice = () => `lite:${crypto.randomUUID()}`;
