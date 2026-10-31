import assert from "node:assert";
import { helpLine } from "./index";

const is311 = (lat: number, lng: number) => assert.match(helpLine({ lat, lng }), /311/, `${lat},${lng}`);
const isEntry = (lat: number, lng: number) => assert.match(helpLine({ lat, lng }), /Entry Point/, `${lat},${lng}`);
const is211 = (lat: number, lng: number) => assert.match(helpLine({ lat, lng }), /^Call 211/, `${lat},${lng}`);

is311(41.8781, -87.6298); // Loop
is311(41.9742, -87.9073); // O'Hare
is311(41.6514, -87.5469); // Hegewisch
isEntry(41.96, -87.824); // Norridge, an enclave inside Chicago
isEntry(42.0451, -87.6877); // Evanston
isEntry(41.885, -87.7845); // Oak Park
isEntry(42.0334, -87.8834); // Des Plaines
is211(41.7508, -88.1535); // Naperville (DuPage)
is211(40.7128, -74.006); // NYC
is211(NaN, NaN);
assert.match(helpLine(null), /^Call 211/);
console.log("ok");
