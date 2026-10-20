import type { ExpoConfig } from "expo/config";

const config: ExpoConfig = {
  name: "SafeStay",
  slug: "safestay",
  version: "1.0.0",
  orientation: "portrait",
  icon: "./assets/images/icon.png",
  scheme: "safestay",
  // One look, same as the website: a vacancy sign is white with dark lettering.
  userInterfaceStyle: "light",
  ios: {
    bundleIdentifier: "org.binaryheart.safestay",
    supportsTablet: false,
    infoPlist: { ITSAppUsesNonExemptEncryption: false },
  },
  android: {
    package: "org.binaryheart.safestay",
    adaptiveIcon: {
      backgroundColor: "#ffffff",
      foregroundImage: "./assets/images/android-icon-foreground.png",
      monochromeImage: "./assets/images/android-icon-monochrome.png",
    },
    // Only ever foreground location; no background permission to explain to review.
    blockedPermissions: [
      "android.permission.ACCESS_BACKGROUND_LOCATION",
      "android.permission.RECORD_AUDIO",
    ],
  },
  plugins: [
    "expo-router",
    "expo-sqlite",
    [
      "expo-splash-screen",
      { backgroundColor: "#ffffff", image: "./assets/images/splash-icon.png", imageWidth: 96 },
    ],
    [
      "expo-location",
      {
        locationWhenInUsePermission:
          "SafeStay uses your location to show the closest shelters and how long the walk is. It never leaves your phone.",
      },
    ],
    ["expo-notifications", { color: "#0a7f3d" }],
    ["react-native-maps", { androidGoogleMapsApiKey: process.env.GOOGLE_MAPS_ANDROID_KEY }],
  ],
  experiments: { typedRoutes: true, reactCompiler: true },
  extra: {
    // Google Maps throws on Android without a key, so the app shows the list alone until one is set.
    androidMaps: Boolean(process.env.GOOGLE_MAPS_ANDROID_KEY),
    ...(process.env.EAS_PROJECT_ID ? { eas: { projectId: process.env.EAS_PROJECT_ID } } : {}),
  },
};

export default config;
