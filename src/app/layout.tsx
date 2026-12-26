import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import "./globals.css";
import { AppProvider } from "@/lib/store";
import { MonitorInit } from "@/components/MonitorInit";
import { PwaRegister } from "@/components/PwaRegister";

export const metadata: Metadata = {
  title: "Vertex — مساحتك الآمنة للتعلم والتواصل",
  description: "مجتمع تعليمي آمن وخالٍ من المشتتات للدراسة والتواصل.",
};

export const viewport: Viewport = {
  themeColor: "#06080B",
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="ar" dir="rtl" data-theme="dark" suppressHydrationWarning>
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="" />
        <link
          href="https://fonts.googleapis.com/css2?family=IBM+Plex+Sans+Arabic:wght@400;500;600;700&family=Cairo:wght@400;600;700&display=swap"
          rel="stylesheet"
        />
      </head>
      <body className="antialiased">
        <AppProvider>
          {children}
          <MonitorInit />
          <PwaRegister />
        </AppProvider>
      </body>
    </html>
  );
}
