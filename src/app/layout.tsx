import type { Metadata, Viewport } from "next";
import { Amiri, Amiri_Quran, Space_Grotesk } from "next/font/google";
import { UPDATE_RELOAD_SCRIPT } from "@/lib/updateReload";
import "./globals.css";

// Headline font. Next.js downloads it once and serves it from the app itself (no tracking, no extra requests).
const display = Space_Grotesk({
  subsets: ["latin"],
  weight: ["500", "600", "700"],
  variable: "--font-space-grotesk",
  display: "swap",
});

// Arabic font for the Athkar tab: Amiri, a classic book-style Naskh that places every vowel mark cleanly.
// Also served by the app itself. Not preloaded, so other pages don't download it: the browser fetches it
// the first time Arabic text is on screen (it then stays in the browser's cache).
const arabic = Amiri({
  subsets: ["arabic", "latin"],
  weight: ["400", "700"],
  variable: "--font-amiri",
  display: "swap",
  preload: false,
});

// The Quran's own font for the surahs in the Athkar tab: Amiri Quran, made for the Mushaf (Uthmani) script and its
// small marks. Served by the app and fetched only when a surah is open, like Amiri above.
const quran = Amiri_Quran({
  subsets: ["arabic"],
  weight: "400",
  variable: "--font-amiri-quran",
  display: "swap",
  preload: false,
});

export const metadata: Metadata = {
  title: "Pulse",
  description: "Your daily feeds in one place: football, AI, banking & markets, world news, gaming, prayer times and Athkar.",
  // Added to the home screen, Pulse opens like an app (its own window, no browser bars) and works offline (public/sw.js).
  manifest: "/manifest.webmanifest",
  appleWebApp: { capable: true, title: "Pulse", statusBarStyle: "black" },
  icons: { apple: "/icons/apple-touch-icon.png" },
};

export const viewport: Viewport = {
  themeColor: "#05060b",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" className={`${display.variable} ${arabic.variable} ${quran.variable}`}>
      <head>
        {/* Reloads once if the page is from before an update and its files are gone (see src/lib/updateReload.ts). */}
        <script dangerouslySetInnerHTML={{ __html: UPDATE_RELOAD_SCRIPT }} />
      </head>
      <body className="min-h-dvh bg-bg text-ink">{children}</body>
    </html>
  );
}
