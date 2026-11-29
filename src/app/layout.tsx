import type { Metadata, Viewport } from "next";
import { Atkinson_Hyperlegible, Pixelify_Sans } from "next/font/google";
import { ToastProvider } from "@/components/ui";
import "./globals.css";

const pixel = Pixelify_Sans({ subsets: ["latin"], variable: "--font-pixelify", weight: ["400", "600", "700"] });
const body = Atkinson_Hyperlegible({ subsets: ["latin"], variable: "--font-atkinson", weight: ["400", "700"] });

export const metadata: Metadata = {
  title: { default: "Lasauge — Daily Gamer Trivia RPG", template: "%s · Lasauge" },
  description: "Five daily gamer trivia quests. The rarer your correct answer, the better your loot. Gear up and beat the bosses.",
  applicationName: "Lasauge",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#12101f",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" className={`${pixel.variable} ${body.variable}`}>
      <body className="app-backdrop antialiased">
        <ToastProvider>
          <div className="device">{children}</div>
        </ToastProvider>
      </body>
    </html>
  );
}
