import { Platform } from "react-native";
import Constants from "expo-constants";
import * as Device from "expo-device";
import * as Notifications from "expo-notifications";
import { readHoldId, type Hold } from "@safestay/core";
import { serverNow, supabase } from "./supabase";

const CHANNEL = "holds";
const REMINDER_KEY = "safestay.reminder";
export const PUSH_KEY = "safestay.pushToken";

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldPlaySound: true,
    shouldSetBadge: false,
    shouldShowBanner: true,
    shouldShowList: true,
  }),
});

/** Android 13+ shows no permission prompt until a channel exists. */
async function allowed(): Promise<boolean> {
  if (Platform.OS === "android") {
    await Notifications.setNotificationChannelAsync(CHANNEL, {
      name: "Bed holds",
      // eslint-disable-next-line import/namespace -- re-exported enum the resolver misses; tsc checks it
      importance: Notifications.AndroidImportance.HIGH,
    });
  }
  const now = await Notifications.getPermissionsAsync();
  if (now.granted) return true;
  if (!now.canAskAgain) return false;
  return (await Notifications.requestPermissionsAsync()).granted;
}

/**
 * "10 minutes left" — scheduled on the phone itself, so it needs no account,
 * no server and no push token. Inexact on Android, which is fine for a nudge.
 */
export async function scheduleHoldReminder(hold: Hold) {
  await cancelHoldReminder();
  const seconds = Math.floor((new Date(hold.expires_at).getTime() - serverNow()) / 1000) - 600;
  if (seconds < 5 || !(await allowed())) return;
  // The permission prompt can sit open while the person releases the hold.
  if (readHoldId() !== hold.id) return;
  const id = await Notifications.scheduleNotificationAsync({
    content: {
      // Staff checking them in never reaches this phone, so it must stay true if they already have.
      title: "Not there yet? 10 minutes left",
      body: `${hold.shelter_name} is holding your bed under the name ${hold.guest_name}. Already checked in? You can ignore this.`,
    },
    trigger: {
      type: Notifications.SchedulableTriggerInputTypes.TIME_INTERVAL,
      seconds,
      channelId: CHANNEL,
    },
  });
  localStorage.setItem(REMINDER_KEY, id);
}

export async function cancelHoldReminder() {
  const id = localStorage.getItem(REMINDER_KEY);
  if (!id) return;
  localStorage.removeItem(REMINDER_KEY);
  await Notifications.cancelScheduledNotificationAsync(id).catch(() => {});
}

/** Staff only: lets the database push "bed reserved" to this phone. */
export async function registerStaffPush() {
  const projectId =
    Constants.expoConfig?.extra?.eas?.projectId ?? Constants.easConfig?.projectId;
  // ponytail: no EAS project yet (or a simulator) means no push; the dashboard still updates live.
  if (!projectId || !Device.isDevice || !(await allowed())) return;
  try {
    const { data: token } = await Notifications.getExpoPushTokenAsync({ projectId });
    const { error } = await supabase.rpc("register_push_token", { p_token: token });
    if (!error) localStorage.setItem(PUSH_KEY, token);
  } catch {
    // No network or no credentials: try again at the next sign-in.
  }
}

/**
 * Before sign-out, so a shared phone stops showing guests' names. False when the
 * server could not be told — signing out anyway would leave the pushes running.
 */
export async function unregisterStaffPush(): Promise<boolean> {
  const token = localStorage.getItem(PUSH_KEY);
  if (!token) return true;
  const { error } = await supabase.rpc("unregister_push_token", { p_token: token });
  if (error) return false;
  localStorage.removeItem(PUSH_KEY);
  return true;
}
