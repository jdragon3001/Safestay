/** The website's palette (src/app/globals.css), so both feel like one product. */
export const c = {
  canvas: "#f4f5f7",
  surface: "#ffffff",
  sunk: "#eef0f3",
  ink: "#1c2530",
  ink2: "#55606e",
  ink3: "#6b7684",
  line: "rgba(28,37,48,0.12)",
  line2: "rgba(28,37,48,0.22)",
  brand: "#0a7f3d",
  brandPressed: "#086b33",
  brandSoft: "#e3f4ea",
  open: "#0a7f3d",
  few: "#a86400",
  full: "#b3362b",
  openSoft: "#e3f4ea",
  fewSoft: "#fdf0d9",
  fullSoft: "#fbeae8",
  me: "#1a73e8",
} as const;

export const radius = { card: 14, sheet: 22, button: 12 } as const;

/** The one lift shadow, for things that sit above the page. */
export const lift = {
  shadowColor: "#1e242d",
  shadowOpacity: 0.12,
  shadowRadius: 16,
  shadowOffset: { width: 0, height: 6 },
  elevation: 4,
} as const;
