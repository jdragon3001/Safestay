import { useEffect, useRef } from "react";
import { StyleSheet, View } from "react-native";
import MapView, { Marker } from "react-native-maps";
import { LEVEL_HEX, levelOf, type Coords, type Shelter } from "@safestay/core";
import { c } from "@/lib/theme";
import { Text } from "./ui";

/** Native maps: Apple Maps on iPhone, Google Maps on Android. Pins carry the free-bed count. */
export default function ShelterMap({
  shelters,
  me,
  onSelect,
  recenter,
  bottomInset = 0,
}: {
  shelters: Shelter[];
  me: Coords | null;
  onSelect: (s: Shelter) => void;
  recenter: number;
  /** How much of the map the sheet covers, so pins frame in the part you can see. */
  bottomInset?: number;
}) {
  const map = useRef<MapView>(null);
  const fitted = useRef(false);

  // Frame every shelter once (plus the person, if we know where they are).
  useEffect(() => {
    if (fitted.current || shelters.length === 0) return;
    fitted.current = true;
    const pts = shelters.map((s) => ({ latitude: s.lat, longitude: s.lng }));
    if (me) pts.push({ latitude: me.lat, longitude: me.lng });
    requestAnimationFrame(() =>
      map.current?.fitToCoordinates(pts, {
        edgePadding: { top: 40, right: 50, bottom: 40, left: 50 },
        animated: false,
      }),
    );
  }, [shelters, me]);

  useEffect(() => {
    if (recenter && me)
      map.current?.animateToRegion(
        { latitude: me.lat, longitude: me.lng, latitudeDelta: 0.04, longitudeDelta: 0.04 },
        350,
      );
  }, [recenter, me]);

  return (
    <MapView
      ref={map}
      style={StyleSheet.absoluteFill}
      mapPadding={{ top: 90, right: 0, bottom: bottomInset, left: 0 }}
      showsUserLocation={me != null}
      showsMyLocationButton={false}
      showsPointsOfInterests={false}
      toolbarEnabled={false}
      rotateEnabled={false}
      pitchEnabled={false}
    >
      {shelters.map((s) => {
        const lv = levelOf(s.available);
        const label = lv === "full" ? (s.accepting ? "Full" : "Closed") : String(s.available);
        return (
          <Marker
            key={s.id}
            coordinate={{ latitude: s.lat, longitude: s.lng }}
            onPress={() => onSelect(s)}
            tracksViewChanges={false}
            accessibilityLabel={`${s.name}, ${lv === "full" ? label : `${s.available} beds free`}`}
          >
            <View style={[pin.body, { backgroundColor: lv === "full" ? c.ink3 : LEVEL_HEX[lv] }]}>
              {/* A map pin is a graphic; the list below carries the same number at any text size. */}
              <Text allowFontScaling={false} style={pin.text}>{label}</Text>
            </View>
            <View style={[pin.tip, { borderTopColor: lv === "full" ? c.ink3 : LEVEL_HEX[lv] }]} />
          </Marker>
        );
      })}
    </MapView>
  );
}

const pin = StyleSheet.create({
  body: {
    minWidth: 34,
    height: 30,
    paddingHorizontal: 9,
    borderRadius: 15,
    borderWidth: 2,
    borderColor: "#fff",
    alignItems: "center",
    justifyContent: "center",
  },
  text: { color: "#fff", fontWeight: "800", fontSize: 14, fontVariant: ["tabular-nums"] },
  tip: {
    alignSelf: "center",
    width: 0,
    height: 0,
    marginTop: -1,
    borderLeftWidth: 6,
    borderRightWidth: 6,
    borderTopWidth: 7,
    borderLeftColor: "transparent",
    borderRightColor: "transparent",
  },
});
