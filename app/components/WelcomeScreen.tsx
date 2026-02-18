"use client";

import { STARTER_QUESTIONS } from "../lib/prompts";

interface WelcomeScreenProps {
  onSelectQuestion: (question: string) => void;
}

export default function WelcomeScreen({ onSelectQuestion }: WelcomeScreenProps) {
  return (
    <div className="flex flex-col items-center justify-center flex-1 px-4 py-8">
      {/* Logo */}
      <div className="mb-6">
        <img
          src="/beri-logo.png"
          alt="Beri"
          className="h-12 w-auto"
          onError={(e) => {
            (e.target as HTMLImageElement).style.display = "none";
          }}
        />
      </div>

      {/* Welcome text */}
      <h1 className="text-xl font-semibold text-beri-white mb-2">
        Welcome to Beri
      </h1>
      <p className="text-beri-white-soft text-sm mb-8 text-center max-w-md">
        Your AI assistant for Haberdashers&apos; Boys&apos; School. Ask me about admissions,
        fees, academics, and more.
      </p>

      {/* Starter question chips */}
      <div className="flex flex-wrap justify-center gap-2 max-w-lg">
        {STARTER_QUESTIONS.map((q) => (
          <button
            key={q}
            onClick={() => onSelectQuestion(q)}
            className="px-4 py-2 rounded-full border border-beri-gold text-beri-gold text-sm
                       hover:bg-beri-gold hover:text-beri-navy transition-colors duration-200
                       focus:outline-none focus:ring-2 focus:ring-beri-gold-light"
          >
            {q}
          </button>
        ))}
      </div>
    </div>
  );
}
