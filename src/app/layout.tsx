import type { Metadata, Viewport } from "next";
import { Archivo } from "next/font/google";
import "./globals.css";

// One family for everything: wordmark, names, and the bed counts.
const archivo = Archivo({
  subsets: ["latin"],
  variable: "--font-archivo",
});

export const metadata: Metadata = {
  title: "SafeStay — a bed tonight",
  description: "Find an open shelter bed near you and hold it for 30 minutes.",
};

export const viewport: Viewport = {
  themeColor: "#ffffff",
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={archivo.variable}>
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
