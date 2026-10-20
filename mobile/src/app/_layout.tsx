import "@/lib/polyfills";
import "@/lib/notify";
import { useEffect } from "react";
import { Stack, router } from "expo-router";
import { StatusBar } from "expo-status-bar";
import * as Notifications from "expo-notifications";
import { c } from "@/lib/theme";

export default function RootLayout() {
  // Tapping a "bed reserved" push opens the staff dashboard.
  const response = Notifications.useLastNotificationResponse();
  useEffect(() => {
    if (response?.notification.request.content.data?.reservation) router.navigate("/staff");
  }, [response]);

  return (
    <>
      <StatusBar style="dark" />
      <Stack
        screenOptions={{
          headerTintColor: c.brand,
          headerTitleStyle: { color: c.ink },
          headerShadowVisible: false,
          headerStyle: { backgroundColor: c.canvas },
          contentStyle: { backgroundColor: c.canvas },
          headerBackButtonDisplayMode: "minimal",
        }}
      >
        <Stack.Screen name="index" options={{ headerShown: false }} />
        <Stack.Screen
          name="shelter/[id]"
          options={{
            presentation: "formSheet",
            headerShown: false,
            sheetAllowedDetents: "fitToContents",
            sheetGrabberVisible: true,
            sheetCornerRadius: 22,
            contentStyle: { backgroundColor: c.surface },
          }}
        />
        <Stack.Screen name="staff/login" options={{ title: "Shelter staff" }} />
        <Stack.Screen name="staff/index" options={{ title: "Tonight's beds" }} />
      </Stack>
    </>
  );
}
