import type { MetadataRoute } from "next";

/** Installable web app for mobile and desktop browsers. */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Lasauge — Daily Trivia RPG",
    short_name: "Lasauge",
    description: "Seven daily trivia questions. Rarer answers drop better loot.",
    start_url: "/hub",
    display: "standalone",
    orientation: "portrait",
    background_color: "#262c2e",
    theme_color: "#262c2e",
    icons: [
      { src: "/sprites/icons/app-192.png", sizes: "192x192", type: "image/png" },
      { src: "/sprites/icons/app-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
    ],
  };
}
