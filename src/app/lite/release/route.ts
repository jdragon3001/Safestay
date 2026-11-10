/** Gives a held bed back, then returns to the start. */
import { releaseHold } from "@/lib/server/beds";
import { messagePage, readDevice } from "@/lib/server/lite";

export async function POST(request: Request) {
  try {
    const device = readDevice(request);
    if (device) await releaseHold(device);
    // 303 so the phone follows with a GET; relative, so it survives a proxy.
    return new Response(null, { status: 303, headers: { Location: "/lite" } });
  } catch (err) {
    console.error("lite release failed", err);
    return messagePage(
      "Something went wrong",
      "Your bed may still be held. Please try again, or call the shelter.",
      503,
    );
  }
}
