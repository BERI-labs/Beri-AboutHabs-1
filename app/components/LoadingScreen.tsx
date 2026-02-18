"use client";

interface LoadingScreenProps {
  llmProgress: number;
  llmText: string;
  embedderProgress: number;
  embedderReady: boolean;
  oramaReady: boolean;
}

export default function LoadingScreen({
  llmProgress,
  llmText,
  embedderProgress,
  embedderReady,
  oramaReady,
}: LoadingScreenProps) {
  return (
    <div className="flex flex-col items-center justify-center min-h-screen bg-beri-navy px-4">
      {/* Logo */}
      <div className="mb-10">
        <img
          src="/beri-logo.png"
          alt="Beri"
          className="h-16 w-auto"
          onError={(e) => {
            (e.target as HTMLImageElement).style.display = "none";
          }}
        />
      </div>

      {/* Progress section */}
      <div className="w-full max-w-md space-y-6">
        {/* Phase 1: LLM */}
        <div>
          <div className="flex justify-between text-sm mb-2">
            <span className="text-beri-white-soft">Language Model</span>
            <span className="text-beri-gold">{Math.round(llmProgress * 100)}%</span>
          </div>
          <div className="w-full h-2 bg-beri-navy-light rounded-full overflow-hidden">
            <div
              className="progress-bar h-full rounded-full"
              style={{ width: `${llmProgress * 100}%` }}
            />
          </div>
          <p className="text-xs text-beri-white-soft mt-1 truncate">{llmText}</p>
        </div>

        {/* Phase 2: Embedder */}
        <div>
          <div className="flex justify-between text-sm mb-2">
            <span className="text-beri-white-soft">Search Engine</span>
            <span className="text-beri-gold">
              {embedderReady ? "100%" : `${Math.round(embedderProgress)}%`}
            </span>
          </div>
          <div className="w-full h-2 bg-beri-navy-light rounded-full overflow-hidden">
            <div
              className="progress-bar h-full rounded-full"
              style={{ width: embedderReady ? "100%" : `${embedderProgress}%` }}
            />
          </div>
          <p className="text-xs text-beri-white-soft mt-1">
            {oramaReady && embedderReady
              ? "Ready"
              : oramaReady
                ? "Loading embedding model..."
                : "Initialising search index..."}
          </p>
        </div>
      </div>

      <p className="text-beri-white-soft text-sm mt-8 text-center max-w-sm">
        First visit downloads ~375 MB of AI models.
        <br />
        Subsequent visits load in seconds.
      </p>
    </div>
  );
}
