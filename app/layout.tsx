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
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
