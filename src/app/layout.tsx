import type { Metadata, Viewport } from "next";
import { IBM_Plex_Sans_Thai } from "next/font/google";
import "./globals.css";

const ibmPlexSansThai = IBM_Plex_Sans_Thai({
  subsets: ["thai", "latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-ibm-plex-thai",
  display: "swap",
});

export const metadata: Metadata = {
  title: {
    default: "the prow — ระบบขายหน้าร้านและรายรับรายจ่ายร้านเสื้อผ้า",
    template: "%s | the prow",
  },
  description:
    "ระบบขายหน้าร้าน (POS) เช็คสต็อกเสื้อผ้า และบันทึกรายรับ-รายจ่ายร้านค้า รองรับมือถือและ PWA",
  applicationName: "the prow",
  appleWebApp: {
    capable: true,
    statusBarStyle: "default",
    title: "the prow",
  },
  formatDetection: {
    telephone: false,
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#111111",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="th" className={ibmPlexSansThai.variable}>
      <body className="min-h-dvh antialiased bg-[var(--color-background)] text-[var(--color-foreground)]">
        {children}
      </body>
    </html>
  );
}
