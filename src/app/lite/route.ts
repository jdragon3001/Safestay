/**
 * /lite — SafeStay for basic phones. GET renders a screen chosen by the query
 * string; POST handles the three forms (hold, release, outcome).
 *
 *   /lite                          your ticket if a bed is held, else "who is staying?"
 *   /lite?kind=male                ask for a ZIP code (skipped in test mode)
 *   /lite?kind=male&zip=47401      shelters within 10 miles of that ZIP
 *   /lite?kind=male&zip=47401&s=…  one shelter, with the form to hold a bed
 */
import { helpLine, type Coords } from "@safestay/core";
import {
  db,
  esc,
  getHold,
  isKind,
  isUuid,
  listBody,
  listShelters,
  menuBody,
  newDevice,
  outcomeBody,
  page,
  setCookie,
  shelterBody,
  ticketBody,
  visitor,
  zipBody,
  zipCoords,
  type Visitor,
} from "@/lib/server/lite";

const YEAR = 365 * 24 * 3600;
const DAY = 24 * 3600;
// Errors reserve_bed raises on purpose; their messages are written for the person.
const EXPECTED = new Set(["P0001", "P0002", "P0003", "22023"]);

/** The held bed, or the "did you get it?" question once its time is up. */
async function holdScreen(v: Visitor): Promise<Response | null> {
  if (!v.device || !v.holdId) return null;
  const h = await getHold(v.holdId, v.device);
  // Same rule as the main site: released, or more than 12 hours old, is forgotten.
  const recent =
    h && h.status !== "cancelled" && Date.now() - new Date(h.expires_at).getTime() < 12 * 3600e3;
  if (!h || !recent) return null;
  const active = h.status === "held" && new Date(h.expires_at).getTime() > Date.now();
  return page(active ? "Your bed is held" : "Your hold has ended", active ? ticketBody(h) : outcomeBody(h), {
    test: v.test,
  });
}

const forget = (request: Request) => setCookie(request, "ss_hold", "", 0);

export async function GET(request: Request) {
  const v = visitor(request);
  try {
    const held = await holdScreen(v);
    if (held) return held;
    // A hold cookie that no longer means anything is cleared on the way past.
    const cookies = v.holdId ? [forget(request)] : [];

    const query = new URL(request.url).searchParams;
    const kind = query.get("kind");
    const zipIn = (query.get("zip") ?? "").trim();
    const zip = /^\d{5}$/.test(zipIn) ? zipIn : undefined;

    if (!isKind(kind)) return page("A bed tonight", menuBody(v.test ? undefined : zip), { cookies, test: v.test });

    let at: Coords | null = null;
    if (!v.test) {
      if (!zipIn) return page("Your ZIP code", zipBody(kind), { cookies });
      at = zip ? zipCoords(zip) : null;
      if (!at) {
        return page("Your ZIP code", zipBody(kind, `${zipIn} is not a ZIP code we know. Please check it.`), {
          cookies,
          status: 400,
        });
      }
    }
    const shownZip = v.test ? undefined : zip;
    const help = helpLine(at);
    const rows = await listShelters(kind, at, v.test);
    const one = rows.find((s) => s.id === query.get("s"));
    return one
      ? page(one.name, shelterBody(kind, shownZip, one), { cookies, help, test: v.test })
      : page("Shelters", listBody(kind, shownZip, rows, help), { cookies, help, test: v.test });
  } catch (err) {
    console.error("lite GET failed", err);
    return page(
      "Something went wrong",
      "<h1>Something went wrong</h1><p>SafeStay could not load the bed counts. Please try again in a minute.</p>",
      { status: 503 },
    );
  }
}

export async function POST(request: Request) {
  const v = visitor(request);
  let action = "";
  try {
    const form = await request.formData();
    const field = (k: string) => String(form.get(k) ?? "").trim();
    action = field("action");

    if (action === "release") {
      if (v.device && v.holdId) {
        const { error } = await db().rpc("cancel_reservation", { p_id: v.holdId, p_device: v.device });
        if (error) throw new Error(error.message);
      }
      return redirectHome([forget(request)]);
    }

    if (action === "outcome") {
      const got = field("got");
      if (v.device && v.holdId && (got === "yes" || got === "no")) {
        const { error } = await db().rpc("report_outcome", {
          p_id: v.holdId,
          p_device: v.device,
          p_got_bed: got === "yes",
        });
        if (error) throw new Error(error.message);
      }
      if (got === "no") {
        return page(
          "Thank you",
          "<h1>We're sorry</h1><p>We've reported that shelter.</p>" +
            '<p><a href="/lite">Find another bed</a></p>',
          { cookies: [forget(request)], test: v.test },
        );
      }
      return redirectHome([forget(request)]);
    }

    if (action !== "hold") return redirectHome([]);

    const kind = field("kind");
    const shelter = field("shelter");
    const zip = field("zip");
    if (!isKind(kind) || !isUuid(shelter)) return redirectHome([]);
    const at = v.test ? null : zipCoords(zip);
    if (!v.test && !at) return page("Your ZIP code", zipBody(kind, "Please enter your ZIP code again."), { status: 400 });

    const device = v.device ?? newDevice();
    const keepDevice = setCookie(request, "ss_device", device, YEAR);
    const { data, error } = await db().rpc("reserve_bed", {
      p_shelter: shelter,
      p_kind: kind,
      p_device: device,
      p_name: field("name"),
      p_lat: at?.lat ?? null,
      p_lng: at?.lng ?? null,
    });

    if (error) {
      if (!EXPECTED.has(error.code ?? "")) throw new Error(error.message);
      // Already holding a bed (often the same form sent twice): show that one.
      if (error.code === "P0001") {
        const held = await holdScreen({ ...v, device });
        if (held) return held;
      }
      const message = error.message.replace(/^.*?:\s*/, "");
      const shownZip = v.test ? undefined : zip;
      const rows = await listShelters(kind, at, v.test);
      const one = rows.find((s) => s.id === shelter);
      const help = helpLine(at);
      return one
        ? page(one.name, shelterBody(kind, shownZip, one, message), { status: 409, cookies: [keepDevice], help, test: v.test })
        : page("Shelters", `<p class="box no">${esc(message)}</p>` + listBody(kind, shownZip, rows, help), {
            status: 409,
            cookies: [keepDevice],
            help,
            test: v.test,
          });
    }

    const id = (data as { id: string }[])[0].id;
    const hold = await getHold(id, device);
    if (!hold) throw new Error("hold vanished after reserve_bed");
    // Rendered straight into this response rather than after a redirect: if the
    // phone drops cookies, the person still sees their name and time left.
    return page("Your bed is held", ticketBody(hold), {
      cookies: [keepDevice, setCookie(request, "ss_hold", id, DAY)],
      test: v.test,
    });
  } catch (err) {
    console.error(`lite POST ${action} failed`, err);
    return page(
      "Something went wrong",
      "<h1>Something went wrong</h1>" +
        `<p>${action === "hold" ? "Your bed may not have been held." : "Please try again."}</p>` +
        '<p><a href="/lite">Go to SafeStay home to check</a></p>',
      { status: 503 },
    );
  }
}

// 303 so the phone follows with a GET; relative, so it survives a proxy.
function redirectHome(cookies: string[]): Response {
  const headers = new Headers({ Location: "/lite", "Cache-Control": "no-store" });
  for (const c of cookies) headers.append("Set-Cookie", c);
  return new Response(null, { status: 303, headers });
}