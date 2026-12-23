import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Drift — Travel, Distilled",
    short_name: "Drift",
    description: "Swipe your next trip. Honest prices. No sign-up.",
    start_url: "/",
    display: "standalone",
    background_color: "#f2f2f7",
    theme_color: "#0071ec",
    icons: [
      {
        src: "/icon-192.png",
        sizes: "192x192",
        type: "image/png",
        purpose: "any",
      },
      {
        src: "/icon-512.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "any",
      },
      {
        src: "/icon.svg",
        sizes: "any",
        type: "image/svg+xml",
        purpose: "any",
      },
    ],
  };
}
