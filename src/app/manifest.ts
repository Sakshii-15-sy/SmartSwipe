import type { MetadataRoute } from "next";

// Lets people "Add to Home Screen" and open SmartSwipe like an app.
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "SmartSwipe",
    short_name: "SmartSwipe",
    description: "Swipe your way to the right job.",
    start_url: "/swipe",
    display: "standalone",
    background_color: "#eef1f6",
    theme_color: "#2447f5",
    icons: [
      { src: "/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png" },
      { src: "/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
