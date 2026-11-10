/**
 * Incoming-SMS webhook, in the format Twilio posts (form-encoded From / Body,
 * answered with TwiML). Point the phone number's "A message comes in" webhook
 * at POST https://<host>/api/sms.
 *
 * The reply travels back on this response, so the texter's number never needs
 * to be stored: it is reduced to a keyed hash that serves as their device id.
 */
import { createHmac, timingSafeEqual } from "node:crypto";
import { replyTo, TROUBLE } from "@/lib/server/sms";

function twiml(message: string): Response {
  const escaped = message
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
  return new Response(
    `<?xml version="1.0" encoding="UTF-8"?><Response><Message>${escaped}</Message></Response>`,
    { headers: { "Content-Type": "text/xml; charset=utf-8", "Cache-Control": "no-store" } },
  );
}

/**
 * Twilio signs each request: base64(HMAC-SHA1(authToken, url + every POST
 * param as key+value, sorted by key)). Without this check anyone who finds the
 * URL could hold beds in other people's names.
 */
function signedByTwilio(request: Request, params: Record<string, string>, token: string): boolean {
  const given = request.headers.get("x-twilio-signature") ?? "";
  // Behind a proxy request.url is the internal address, not the one Twilio signed.
  const url = process.env.SMS_WEBHOOK_URL ?? request.url;
  const payload = Object.keys(params)
    .sort()
    .reduce((acc, key) => acc + key + params[key], url);
  const expected = createHmac("sha1", token).update(payload, "utf8").digest("base64");
  const a = Buffer.from(given);
  const b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
}

function deviceFor(phone: string): string {
  const secret = process.env.SMS_HASH_SECRET ?? process.env.TWILIO_AUTH_TOKEN ?? "safestay-dev";
  return "sms:" + createHmac("sha256", secret).update(phone).digest("hex").slice(0, 32);
}

export async function POST(request: Request) {
  const form = await request.formData();
  const params: Record<string, string> = {};
  for (const [key, value] of form.entries()) {
    if (typeof value === "string") params[key] = value;
  }

  const token = process.env.TWILIO_AUTH_TOKEN;
  if (token) {
    if (!signedByTwilio(request, params, token)) {
      return new Response("Bad signature", { status: 403 });
    }
  } else if (process.env.NODE_ENV === "production") {
    // Never run an open, unsigned booking endpoint in production.
    return new Response("SMS is not configured", { status: 503 });
  }

  const from = params.From;
  if (!from) return new Response("Missing From", { status: 400 });

  try {
    return twiml(await replyTo(params.Body ?? "", deviceFor(from)));
  } catch (err) {
    console.error("sms webhook failed", err);
    return twiml(TROUBLE);
  }
}
