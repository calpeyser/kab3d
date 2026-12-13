import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Kab3D — Interactive 3D Kabbalistic Architecture & AI Studio",
  description:
    "Explore, modify, and serialize 3D Kabbalistic structures—including the Seven Sephirot, Etz Chaim, and Four Worlds—with Three.js, Vercel Blob, and an AI Scholar powered by Grok.",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link
          rel="preconnect"
          href="https://fonts.gstatic.com"
          crossOrigin="anonymous"
        />
        <link
          href="https://fonts.googleapis.com/css2?family=Cinzel:wght@500;600;700&family=Inter:wght@400;500;600;700&family=JetBrains+Mono:wght@400;500&display=swap"
          rel="stylesheet"
        />
      </head>
      <body className="font-sans antialiased bg-obsidian-950 text-slate-100">
        {children}
      </body>
    </html>
  );
}
