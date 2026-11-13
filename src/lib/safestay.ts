export * from "@safestay/core";
import { setTestMode as setCoreTestMode, type Coords } from "@safestay/core";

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

/**
 * Test mode lives in localStorage, which the server-rendered /lite pages
 * cannot read, so it is mirrored into a cookie. Shadows the core version.
 */
export function setTestMode(on: boolean) {
  setCoreTestMode(on);
  document.cookie = on
    ? "ss_test=1; Path=/; Max-Age=31536000; SameSite=Lax"
    : "ss_test=; Path=/; Max-Age=0; SameSite=Lax";
}
