// Imported first, before anything that touches these globals.
import "react-native-url-polyfill/auto";
// A real localStorage, so @safestay/core's device id, name and hold helpers run unchanged.
import "expo-sqlite/localStorage/install";
import { randomUUID } from "expo-crypto";

const c = ((globalThis as { crypto?: Partial<Crypto> }).crypto ??= {});
if (!c.randomUUID) c.randomUUID = randomUUID as Crypto["randomUUID"];
