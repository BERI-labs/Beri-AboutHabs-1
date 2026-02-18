"use client";

import { useState } from "react";
import type { SearchResult } from "../lib/types";

interface SourcePanelProps {
  sources: SearchResult[];
}

export default function SourcePanel({ sources }: SourcePanelProps) {
  const [open, setOpen] = useState(false);

  if (!sources || sources.length === 0) return null;

  return (
    <div className="mt-2">
      <button
        onClick={() => setOpen(!open)}
        className="text-xs text-beri-gold hover:text-beri-gold-light transition-colors flex items-center gap-1"
      >
        <span className={`transform transition-transform ${open ? "rotate-90" : ""}`}>
          ▶
        </span>
        Sources ({sources.length})
      </button>
      <div className={`source-panel ${open ? "open" : ""}`}>
        <div className="mt-2 space-y-2">
          {sources.map((source, i) => (
            <div
              key={i}
              className="text-xs bg-beri-navy-light rounded px-3 py-2 border-l-2 border-beri-gold"
            >
              <div className="font-medium text-beri-gold-light mb-1">
                {source.chunk.title}
              </div>
              <div className="text-beri-white-soft line-clamp-2">
                {source.chunk.text.slice(0, 150)}...
              </div>
              <div className="text-beri-white-soft mt-1 opacity-60">
                Score: {source.score.toFixed(3)}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
