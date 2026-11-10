/**
 * Holds a bed from the basic-phone form. The ticket is rendered straight into
 * this response rather than after a redirect: if the phone's browser drops
 * cookies, the person still sees the name and the time to arrive by.
 */
import type { BedKind } from "@/lib/safestay";
import { activeHold, cleanName, holdBed, KINDS, listBeds } from "@/lib/server/beds";
import {
  deviceCookie,
  messagePage,
  newDevice,
  readDevice,
  shelterPage,
  ticketPage,
} from "@/lib/server/lite";

const WHY: Record<string, string> = {
  taken: "That bed was just taken. Here is what is left.",
  not_offered: "That shelter does not offer this bed type.",
  bad_name: "Please enter a first name so staff can find your bed.",
  error: "Something went wrong. Please try again, or call the shelter.",
};

export async function POST(request: Request) {
  try {
    const form = await request.formData();
    const kind = String(form.get("kind") ?? "") as BedKind;
    const shelterId = String(form.get("shelter") ?? "");
    const name = cleanName(String(form.get("name") ?? ""));
    if (!KINDS.includes(kind)) return messagePage("Not found", "Please start again.", 400);

    const device = readDevice(request) ?? newDevice();
    const headers = { "Set-Cookie": deviceCookie(request, device) };

    const result = name
      ? await holdBed(shelterId, kind, device, name)
      : ({ ok: false, reason: "bad_name" } as const);
    if (result.ok) return ticketPage(result.hold, { headers });

    if (result.reason === "have_hold") {
      const mine = await activeHold(device);
      if (mine) return ticketPage(mine, { headers });
    }

    // Show the shelter again with fresh numbers and the reason it did not work.
    const shelter = (await listBeds(kind)).find((b) => b.id === shelterId);
    if (!shelter) return messagePage("Not found", "That shelter is not listed. Please start again.", 404);
    return shelterPage(kind, shelter, WHY[result.reason] ?? WHY.error);
  } catch (err) {
    console.error("lite hold failed", err);
    return messagePage(
      "Something went wrong",
      "Your bed may not have been held. Please go back and check, or call 211.",
      503,
    );
  }
}
