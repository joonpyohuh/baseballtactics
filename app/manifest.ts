import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "BT — Baseball Tactics",
    short_name: "BT",
    description: "팀 케미스트리로 우승을 노리는 야구 오토배틀러",
    start_url: "/",
    display: "standalone",
    orientation: "portrait",
    background_color: "#070B16",
    theme_color: "#070B16",
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png" },
    ],
  };
}
