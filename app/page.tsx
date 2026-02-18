"use client";

import dynamic from "next/dynamic";

// Dynamic import to avoid SSR issues with Web Workers and WebGPU
const ChatWindow = dynamic(() => import("./components/ChatWindow"), {
  ssr: false,
  loading: () => (
    <div className="flex items-center justify-center min-h-screen bg-beri-navy">
      <div className="text-beri-white-soft text-sm">Loading Beri...</div>
    </div>
  ),
});

export default function Home() {
  return (
    <main className="h-screen">
      <ChatWindow />
    </main>
  );
}
