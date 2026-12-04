import type { Metadata, Viewport } from "next";
import { Atkinson_Hyperlegible, Rubik } from "next/font/google";
import { ToastProvider } from "@/components/ui";
import "./globals.css";

const pixel = Rubik({ subsets: ["latin"], variable: "--font-pixelify", weight: ["500", "600", "700"] });
const body = Atkinson_Hyperlegible({ subsets: ["latin"], variable: "--font-atkinson", weight: ["400", "700"] });

export const metadata: Metadata = {
  title: { default: "Lasauge — Daily Trivia RPG", template: "%s · Lasauge" },
  description: "Seven daily school trivia questions, 1st to 10th grade. The rarer your answer, the harder you hit the raid boss.",
  applicationName: "Lasauge",
  icons: { icon: "/sprites/icons/app-32.png", apple: "/sprites/icons/app-180.png" },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#262c2e",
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
