import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Beri — Haberdashers' Boys' School Assistant",
  description:
    "AI assistant for Haberdashers' Boys' School. Ask about admissions, fees, academics, and more.",
  icons: {
    icon: "/favicon.png",
  },
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const basePath = process.env.NEXT_PUBLIC_BASE_PATH || "";

  return (
    <html lang="en">
      <head>
        {/* Enable COOP/COEP for WebGPU on hosts without custom header support (e.g. GitHub Pages) */}
        <script src={`${basePath}/coi-serviceworker.js`} />
      </head>
      <body>{children}</body>
    </html>
  );
}
