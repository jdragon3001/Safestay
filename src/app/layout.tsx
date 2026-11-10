import type { Metadata, Viewport } from "next";
import { Instrument_Sans, Fraunces } from "next/font/google";
import "./globals.css";

const sans = Instrument_Sans({
  subsets: ["latin"],
  variable: "--font-instrument-sans",
});

// Fraunces carries the warmth: bed counts, the hold code, headings.
const display = Fraunces({
  subsets: ["latin"],
  variable: "--font-fraunces",
  axes: ["SOFT", "opsz"],
});

export const metadata: Metadata = {
  title: "SafeStay — a bed tonight",
  description: "Find an open shelter bed near you and hold it for 30 minutes.",
};

export const viewport: Viewport = {
  themeColor: "#f6f2ec",
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${sans.variable} ${display.variable}`}>
      <body>
        <noscript>
          <p style={{ padding: 12 }}>
            <a href="/lite">SafeStay simple version — works on any phone</a>
          </p>
        </noscript>
        {children}
      </body>
    </html>
  );
}
