import "./polyfills";
import { AppState, Platform } from "react-native";
import { createClient } from "@supabase/supabase-js";

// The Android emulator reaches the computer it runs on at 10.0.2.2, not 127.0.0.1.
const local = (u: string) =>
  __DEV__ && Platform.OS === "android" ? u.replace(/127\.0\.0\.1|localhost/, "10.0.2.2") : u;

export const WEB_URL = local(process.env.EXPO_PUBLIC_WEB_URL ?? "");

export const supabase = createClient(
  local(process.env.EXPO_PUBLIC_SUPABASE_URL!),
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
  if (state === "active") supabase.auth.startAutoRefresh();
  else supabase.auth.stopAutoRefresh();
});

/** Postgres raises "That bed was just taken." — strip any "ERROR: " style prefix. */
export const cleanError = (m: string) => m.replace(/^.*?:\s*/, "");
