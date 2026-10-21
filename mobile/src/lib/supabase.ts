import "./polyfills";
import { AppState, Platform } from "react-native";
import Constants from "expo-constants";
import { createClient } from "@supabase/supabase-js";

// In development, ".env.local" says 127.0.0.1 and the app swaps in the address
// of the computer Metro is running on — so a real phone on Wi-Fi (or a hotspot)
// reaches it without editing anything. The Android emulator's fallback is 10.0.2.2.
const metroHost = Constants.expoConfig?.hostUri?.split(":")[0];
const devHost =
  metroHost && !/^(localhost|127\.0\.0\.1)$/.test(metroHost)
    ? metroHost
    : Platform.OS === "android"
      ? "10.0.2.2"
      : null;
const local = (u: string) => (__DEV__ && devHost ? u.replace(/127\.0\.0\.1|localhost/, devHost) : u);

export const WEB_URL = local(process.env.EXPO_PUBLIC_WEB_URL ?? "");

const SUPABASE_URL = local(process.env.EXPO_PUBLIC_SUPABASE_URL!);

export const supabase = createClient(
  SUPABASE_URL,
  process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY!,
  {
    auth: {
      storage: localStorage,
      autoRefreshToken: true,
      persistSession: true,
      detectSessionInUrl: false,
    },
  },
);

// A phone app is paused in the background; refreshing a token then just fails.
AppState.addEventListener("change", (state) => {
  if (state === "active") {
    supabase.auth.startAutoRefresh();
    syncClock();
  } else supabase.auth.stopAutoRefresh();
});

/** Postgres raises "That bed was just taken." — strip any "ERROR: " style prefix. */
export const cleanError = (m: string) => m.replace(/^.*?:\s*/, "");

/**
 * Holds expire on the server's clock. A phone set a minute slow would show a
 * minute more than the person really has, so countdowns use the server's time,
 * read once from an HTTP Date header (second resolution is plenty here).
 */
let offset = 0;
export const serverNow = () => Date.now() + offset;
export async function syncClock() {
  try {
    const sent = Date.now();
    const res = await fetch(`${SUPABASE_URL}/auth/v1/health`, { method: "GET" });
    const date = res.headers.get("date");
    if (date) offset = new Date(date).getTime() + 500 - (sent + Date.now()) / 2;
  } catch {
    // Offline: the phone's own clock is the best we have.
  }
}
syncClock();
