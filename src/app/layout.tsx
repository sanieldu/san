import type { Metadata, Viewport } from "next";
import { Albert_Sans, Gilda_Display } from "next/font/google";
import "./globals.css";

// Next downloads these fonts once at build time and serves them from this site.
const gilda = Gilda_Display({ weight: "400", subsets: ["latin"], variable: "--font-gilda" });
const albert = Albert_Sans({ subsets: ["latin"], variable: "--font-albert" });

export const metadata: Metadata = {
  title: "Daniel Su",
  description: "Economics student at Western University, looking for a Summer 2027 internship.",
  // Keeps search engines away until launch.
  robots: { index: false, follow: false },
};

export const viewport: Viewport = { themeColor: "#e6f2f7" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${gilda.variable} ${albert.variable}`}>
      <body>{children}</body>
    </html>
  );
}
