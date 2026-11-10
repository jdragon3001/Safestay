/**
 * /lite — SafeStay for basic phones. One GET handler, three views chosen by
 * the query string, so every screen is an ordinary link away:
 *
 *   /lite                    who is staying?  (or your ticket, if a bed is held)
 *   /lite?kind=male          the list for that bed type
 *   /lite?kind=male&s=1      one shelter, with the form to hold a bed
 */
import type { BedKind } from "@/lib/safestay";
import { activeHold, KINDS, listBeds } from "@/lib/server/beds";
import {
  listPage,
  menuPage,
  messagePage,
  readDevice,
  shelterPage,
  ticketPage,
} from "@/lib/server/lite";

export async function GET(request: Request) {
  try {
    const device = readDevice(request);
    const hold = device ? await activeHold(device) : null;
    if (hold) return ticketPage(hold);

    const query = new URL(request.url).searchParams;
    const kind = query.get("kind") as BedKind | null;
    if (!kind || !KINDS.includes(kind)) return menuPage();

    const beds = await listBeds(kind);
    const code = Number(query.get("s"));
    const shelter = code ? beds.find((b) => b.sms_code === code) : undefined;
    return shelter ? shelterPage(kind, shelter) : listPage(kind, beds);
  } catch (err) {
    console.error("lite failed", err);
    return messagePage(
      "Something went wrong",
      "SafeStay could not load the bed counts. Please try again in a minute, or call 211.",
      503,
    );
  }
}
