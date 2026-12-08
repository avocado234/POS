import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "ClothPOS — ร้านเสื้อผ้า POS & บัญชี",
    short_name: "ClothPOS",
    description:
      "ระบบขายหน้าร้าน เช็คสต็อก และบันทึกรายรับ-รายจ่ายสำหรับร้านเสื้อผ้า",
    start_url: "/pos",
    display: "standalone",
    background_color: "#f8fafc",
    theme_color: "#1e293b",
    orientation: "portrait",
    icons: [
      {
        src: "/icons/icon-192.svg",
        sizes: "192x192",
        type: "image/svg+xml",
        purpose: "any",
      },
      {
        src: "/icons/icon-512.svg",
        sizes: "512x512",
        type: "image/svg+xml",
        purpose: "maskable",
      },
    ],
  };
}
