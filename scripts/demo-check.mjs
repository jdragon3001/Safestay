/**
 * One runnable check for the whole demo: a seeker holds a bed, the admin sees
 * the hold appear live, marks them arrived, and the public count settles.
 * Also shoots screenshots at phone and desktop widths.
 *
 *   node scripts/demo-check.mjs [baseUrl]
 */
import { chromium } from "playwright";
import { mkdirSync } from "node:fs";

const BASE = process.argv[2] ?? "http://127.0.0.1:3210";
const SHOTS = "screenshots";
mkdirSync(SHOTS, { recursive: true });

const ok = (label) => process.stdout.write((`  ok  ${label}`) + "\n");
function assert(cond, label) {
  if (!cond) throw new Error(`FAILED: ${label}`);
  ok(label);
}

const browser = await chromium.launch();
// The demo shelters only show in test mode (the "⋯" next to staff sign in).
const seekerContext = async (opts) => {
  const ctx = await browser.newContext(opts);
  await ctx.addInitScript(() => localStorage.setItem("safestay.test", "on"));
  return ctx;
};

// ---- seeker: a woman with a phone, standing near downtown Bloomington ----
const phone = await seekerContext({
  viewport: { width: 390, height: 844 },
  deviceScaleFactor: 2,
  geolocation: { latitude: 39.1653, longitude: -86.5264 },
  permissions: ["geolocation"],
  locale: "en-US",
});
const seeker = await phone.newPage();
await seeker.goto(`${BASE}/find`, { waitUntil: "networkidle" });
await seeker.screenshot({ path: `${SHOTS}/1-onboarding.png` });

await seeker.getByRole("button", { name: "A woman" }).click();
await seeker.getByRole("button", { name: "Show shelters near me" }).click();
await seeker.waitForSelector("text=Has room tonight", { timeout: 15000 });
await seeker.waitForTimeout(1500);
await seeker.screenshot({ path: `${SHOTS}/2-map.png` });
ok("seeker reached the map with location");

// Pick the shelter the admin we log into owns.
// The dot must be on screen, not merely rendered somewhere off the viewport.
{
  const dot = seeker.locator(".safestay-me");
  await dot.waitFor({ state: "visible", timeout: 10000 });
  const box = await dot.boundingBox();
  const vp = seeker.viewportSize();
  assert(
    box && box.x >= 0 && box.y >= 0 && box.x + box.width <= vp.width && box.y + box.height <= vp.height,
    "the you-are-here dot is inside the viewport",
  );
}

await seeker.getByRole("button", { name: /Anchor/ }).first().click();
await seeker.waitForTimeout(700);
await seeker.screenshot({ path: `${SHOTS}/3-shelter.png` });

const before = Number(
  await seeker.getByTestId("sheet-available").textContent(),
);

// ---- admin: staff at the Anchor House intake desk ----
const desk = await browser.newContext({ viewport: { width: 1280, height: 860 } });
const admin = await desk.newPage();
await admin.goto(`${BASE}/admin/login`, { waitUntil: "networkidle" });
await admin.screenshot({ path: `${SHOTS}/5-admin-login.png` });
await admin.getByLabel("Email").fill("shelter1@safestay.demo"); // Anchor House, alphabetically first
await admin.getByLabel("Password").fill("demo1234");
await admin.getByRole("button", { name: "Sign in" }).click();
await admin.waitForSelector('[data-testid="arrivals"]', { timeout: 20000 });
assert(
  await admin.getByTestId("no-arrivals").isVisible(),
  "admin starts with no arrivals",
);
await admin.screenshot({ path: `${SHOTS}/6-admin-empty.png` });

// ---- the moment that matters ----
const GUEST = "Marcus";
assert(
  await seeker.getByRole("button", { name: /Hold a bed/ }).isDisabled(),
  "cannot hold a bed without giving a name",
);
await seeker.getByPlaceholder("e.g. Marcus").fill(GUEST);
await seeker.getByRole("button", { name: /Hold a bed/ }).click();
await seeker.waitForSelector("text=Give your name at the door", { timeout: 15000 });
const code = (await seeker.locator("p.text-brand").first().textContent()).trim();
assert(code === GUEST, `the ticket shows the guest name (${code})`);
await seeker.waitForTimeout(800);
await seeker.screenshot({ path: `${SHOTS}/4-ticket.png` });

await admin.waitForSelector(`text=${code}`, { timeout: 10000 });
ok(`admin saw the hold for ${code} pushed in live, no refresh`);
await admin.screenshot({ path: `${SHOTS}/7-admin-arrival.png` });

// ---- admin checks them in ----
await admin.getByRole("button", { name: "Arrived" }).first().click();
await admin.waitForSelector('[data-testid="no-arrivals"]', { timeout: 10000 });
ok("marking arrived clears the hold and fills the bed");

// ---- the seeker's ticket is spent; a fresh device sees the lower count ----
const fresh = await seekerContext({ viewport: { width: 390, height: 844 } });
const other = await fresh.newPage();
await other.goto(`${BASE}/find`, { waitUntil: "networkidle" });
await other.getByRole("button", { name: "A woman" }).click();
await other.getByRole("button", { name: "Show shelters near me" }).click();
await other.waitForSelector("text=Has room tonight", { timeout: 15000 });
await other.getByRole("button", { name: /Anchor/ }).first().click();
await other.waitForTimeout(600);
const after = Number(await other.getByTestId("sheet-available").textContent());
assert(after === before - 1, `public count dropped ${before} → ${after} after check-in`);

// ---- returning visitor: onboarding is skipped, location must STILL happen ----
const returning = await seekerContext({
  viewport: { width: 390, height: 844 },
  geolocation: { latitude: 39.1653, longitude: -86.5264 },
  permissions: ["geolocation"],
});
const back = await returning.newPage();
await back.goto(`${BASE}/find`, { waitUntil: "networkidle" });
await back.getByRole("button", { name: "A woman" }).click();
await back.getByRole("button", { name: "Show shelters near me" }).click();
await back.waitForSelector("text=Closest first", { timeout: 15000 });
await back.reload({ waitUntil: "networkidle" });
await back.waitForSelector("text=Closest first", { timeout: 15000 });
assert(
  await back.getByText(/\d+ min walk$/).first().isVisible(),
  "returning visitor is located again without onboarding",
);

// ---- someone who said no to location can turn it back on ----
const skipper = await seekerContext({
  viewport: { width: 390, height: 844 },
  geolocation: { latitude: 39.1653, longitude: -86.5264 },
});
const sk = await skipper.newPage();
await sk.goto(`${BASE}/find`, { waitUntil: "networkidle" });
await sk.getByRole("button", { name: "A woman" }).click();
await sk.getByRole("button", { name: "Show shelters near me" }).click();
await sk.waitForSelector("text=Has room tonight", { timeout: 15000 });
await skipper.grantPermissions(["geolocation"]);
await sk.getByRole("button", { name: "Use my location" }).click();
await sk.waitForSelector("text=Closest first", { timeout: 15000 });
ok("saying no to location is recoverable from the list header");

// The map has already framed itself by now, so this is the path where a
// mid-flight Leaflet zoom animation used to swallow the move and strand the dot.
await sk.waitForTimeout(1200);
{
  const box = await sk.locator(".safestay-me").boundingBox();
  const vp = sk.viewportSize();
  assert(
    box && box.x >= 0 && box.x + box.width <= vp.width && box.y >= 0 && box.y + box.height <= vp.height,
    "dot is on screen when location arrives after the map has framed",
  );
}

await sk.getByRole("button", { name: "Show where I am" }).click();
await sk.waitForTimeout(900);
{
  const box = await sk.locator(".safestay-me").boundingBox();
  const vp = sk.viewportSize();
  assert(
    box && Math.abs(box.x + box.width / 2 - vp.width / 2) < 40,
    "\"Show where I am\" recenters the map on the dot",
  );
}
await sk.screenshot({ path: `${SHOTS}/8-located.png` });

await browser.close();
process.stdout.write(("\nAll demo checks passed. Screenshots in ./screenshots\n") + "\n");
