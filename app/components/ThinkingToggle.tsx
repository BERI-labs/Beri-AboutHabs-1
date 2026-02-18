"use client";

import { useState } from "react";

interface ThinkingToggleProps {
  enabled: boolean;
  onToggle: (enabled: boolean) => void;
}

export default function ThinkingToggle({ enabled, onToggle }: ThinkingToggleProps) {
  const [showWarning, setShowWarning] = useState(false);

  const handleToggle = () => {
    const newValue = !enabled;
    onToggle(newValue);
    if (newValue) {
      setShowWarning(true);
      setTimeout(() => setShowWarning(false), 3000);
    }
  };

  return (
    <div className="relative">
      <button
        onClick={handleToggle}
        className={`flex items-center gap-2 px-3 py-1.5 rounded-full text-xs transition-colors
          ${enabled
            ? "bg-beri-gold text-beri-navy font-medium"
            : "bg-beri-navy-light text-beri-white-soft hover:bg-beri-navy-mid"
          }`}
      >
        <span>🧠</span>
        <span>Thinking {enabled ? "On" : "Off"}</span>
      </button>

      {/* Warning toast */}
      {showWarning && (
        <div className="absolute top-full mt-2 right-0 bg-beri-surface border border-beri-gold rounded-lg px-3 py-2 text-xs text-beri-gold-light whitespace-nowrap shadow-lg z-50">
          Thinking mode may be slower and use more tokens
        </div>
      )}
    </div>
  );
}
