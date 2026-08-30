"use client";

import { useEffect, useRef } from "react";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import { LEVEL_HEX, levelOf, type Coords, type Shelter } from "@/lib/safestay";

/**
 * The signature: a shelter is a lit window. Beds free = the light is on and it
 * glows; full = the window is dark. You read the map the way you read a street
 * at dusk — which lights are on — before you read a single word.
 */
function windowIcon(s: Shelter, selected: boolean) {
  const level = levelOf(s.available);
  const hex = LEVEL_HEX[level];
  const lit = level !== "full";
  const size = selected ? 44 : 36;
  const glow = lit
    ? `box-shadow:0 0 0 ${selected ? 6 : 4}px ${hex}22, 0 0 ${selected ? 26 : 16}px ${hex}66;`
    : "";
  return L.divIcon({
    className: "",
    iconSize: [size, size],
    iconAnchor: [size / 2, size / 2],
    html: `
      <div style="
        width:${size}px;height:${size}px;border-radius:11px;
        background:${lit ? hex : "#cfc8bd"};
        border:2px solid rgba(255,253,249,.92);
        display:grid;place-items:center;
        color:#fffdf9;font-family:var(--font-fraunces),Georgia,serif;
        font-weight:600;font-size:${selected ? 17 : 14}px;font-variant-numeric:tabular-nums;
        transition:all 200ms cubic-bezier(.23,1,.32,1);${glow}
      ">${lit ? s.available : ""}</div>`,
  });
}

/**
 * "You are here" is the one thing on this map nobody should have to hunt for,
 * so it borrows the signal every phone map already taught people: a blue dot
 * with a white collar and a soft halo, pulsing just enough to catch the eye.
 */
function youIcon() {
  return L.divIcon({
    className: "",
    iconSize: [22, 22],
    iconAnchor: [11, 11],
    html: `<div class="safestay-me"></div>`,
  });
}

/**
 * Point the map at a place and lift it into the upper half — the bottom sheet
 * owns everything below, so a plain setView() drops the target behind it.
 */
function focusOn(m: L.Map, at: Coords, zoom: number) {
  const mm = m as unknown as { _loaded?: boolean; _animatingZoom?: boolean; _panAnim?: unknown };
  console.log("[focusOn] in ", JSON.stringify(m.getCenter()), m.getZoom(),
    "loaded=", mm._loaded, "connected=", m.getContainer().isConnected,
    "maps=", document.querySelectorAll(".leaflet-container").length,
    "ownsDot=", m.getContainer().contains(document.querySelector(".safestay-me")),
    "sameAsDom=", m.getContainer() === document.querySelector(".leaflet-container"),
    "panes=", m.getContainer().childElementCount);
  m.setView([at.lat, at.lng], zoom, { animate: false });
  console.log("[focusOn] mid", JSON.stringify(m.getCenter()), m.getZoom());
  const p = m.latLngToContainerPoint([at.lat, at.lng]);
  m.setView(m.containerPointToLatLng([p.x, p.y + m.getSize().y * 0.2]), zoom, { animate: true });
  console.log("[focusOn] out", JSON.stringify(m.getCenter()), m.getZoom());
  setTimeout(() => console.log("[focusOn] settled", JSON.stringify(m.getCenter()), m.getZoom()), 1500);
}

type Props = {
  shelters: Shelter[];
  me: Coords | null;
  selectedId: string | null;
  onSelect: (id: string) => void;
  /** Bumping this number recenters the map on the seeker. */
  recenter: number;
};

export default function ShelterMap({ shelters, me, selectedId, onSelect, recenter }: Props) {
  const host = useRef<HTMLDivElement>(null);
  const map = useRef<L.Map | null>(null);
  const markers = useRef<Record<string, L.Marker>>({});
  const meMarker = useRef<L.Marker | null>(null);
  // Held in a ref so a changing handler never tears down and rebuilds the map.
  const onSelectRef = useRef(onSelect);
  useEffect(() => {
    onSelectRef.current = onSelect;
  }, [onSelect]);

  useEffect(() => {
    if (map.current || !host.current) return;
    const m = L.map(host.current, {
      zoomControl: false,
      attributionControl: true,
    }).setView([39.164, -86.539], 14);
    // Esri's topo basemap: keyless, and the closest keyless raster to the plain
    // white-road Google look people expect. (CARTO now watermarks without a key,
    // and OSM's own tile servers block apps that lean on them like this.)
    L.tileLayer(
      "https://server.arcgisonline.com/ArcGIS/rest/services/World_Topo_Map/MapServer/tile/{z}/{y}/{x}",
      { attribution: "&copy; Esri, OpenStreetMap contributors", maxZoom: 19 },
    ).addTo(m);
    L.control.zoom({ position: "topright" }).addTo(m);
    map.current = m;
    return () => {
      m.remove();
      map.current = null;
      markers.current = {};
      meMarker.current = null;
    };
  }, []);

  useEffect(() => {
    const m = map.current;
    if (!m) return;
    Object.values(markers.current).forEach((mk) => mk.remove());
    markers.current = {};
    shelters.forEach((s) => {
      const mk = L.marker([s.lat, s.lng], {
        icon: windowIcon(s, s.id === selectedId),
        zIndexOffset: s.id === selectedId ? 1000 : 0,
      })
        .addTo(m)
        .on("click", () => onSelectRef.current(s.id));
      markers.current[s.id] = mk;
    });
  }, [shelters, selectedId]);

  useEffect(() => {
    const m = map.current;
    if (!m || !me) return;
    meMarker.current?.remove();
    meMarker.current = L.marker([me.lat, me.lng], { icon: youIcon(), interactive: false }).addTo(m);
  }, [me]);

  // Where the map looks on arrival. Shelters almost always load before
  // geolocation resolves, so a one-shot flag would lock the view in before we
  // know where the person is; reframe once more the moment location lands.
  const framedWith = useRef<"nothing" | "shelters" | "me">("nothing");
  useEffect(() => {
    const m = map.current;
    if (!m || shelters.length === 0) return;
    console.log("[frame]", framedWith.current, JSON.stringify(me));
    if (framedWith.current === "me") return;
    if (framedWith.current === "shelters" && !me) return;

    if (me) {
      // Once we know where they are, that is the anchor — same as any maps app.
      // Fitting shelters and the seeker into one padded box put the dot
      // off-screen exactly when it mattered most.
      focusOn(m, me, 14);
    } else {
      m.fitBounds(L.latLngBounds(shelters.map((s) => [s.lat, s.lng])), {
        paddingTopLeft: [48, 40],
        paddingBottomRight: [48, Math.round(m.getSize().y * 0.46)],
        maxZoom: 15,
      });
    }
    framedWith.current = me ? "me" : "shelters";
  }, [shelters, me]);

  useEffect(() => {
    const m = map.current;
    if (recenter > 0 && me && m) focusOn(m, me, 16);
  }, [recenter, me]);

  // The sheet covers the lower half; keep the chosen shelter above it.
  useEffect(() => {
    const m = map.current;
    if (!m || !selectedId) return;
    const s = shelters.find((x) => x.id === selectedId);
    if (s) focusOn(m, s, Math.max(m.getZoom(), 15));
  }, [selectedId, shelters]);

  return <div ref={host} className="h-full w-full" />;
}
