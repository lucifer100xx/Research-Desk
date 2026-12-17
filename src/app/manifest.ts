import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "ResearchDesk",
    short_name: "ResearchDesk",
    description: "Collect. Collaborate. Discover.",
    start_url: "/dashboard",
    display: "standalone",
    background_color: "#FBF9F5",
    theme_color: "#AE7458",
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png" },
      { src: "/icons/icon-maskable.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
