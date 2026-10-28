import "@/lib/polyfills";
import "@/lib/notify";
import { useEffect } from "react";
import { LogBox } from "react-native";
import { Stack, router } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import * as Notifications from "expo-notifications";
import { c } from "@/lib/theme";

// @gorhom/bottom-sheet passes worklet dependency arrays that Reanimated 4 ignores
// on native; harmless, but the dev toast covers the bottom of the list.
LogBox.ignoreLogs(["[Reanimated] Dependencies should only be used on the web"]);

export default function RootLayout() {
  // Tapping a "bed reserved" push opens the staff dashboard.
  const response = Notifications.useLastNotificationResponse();
  useEffect(() => {
    if (response?.notification.request.content.data?.reservation) router.navigate("/staff");
  }, [response]);

  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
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
        <Stack.Screen
          name="test-mode"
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
        <Stack.Screen name="staff/delete" options={{ title: "Delete account", presentation: "modal" }} />
      </Stack>
    </GestureHandlerRootView>
  );
}
