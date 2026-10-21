export * from "@safestay/core";
import type { Coords } from "@safestay/core";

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
