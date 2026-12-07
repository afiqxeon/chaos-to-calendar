import React from "react";
import { Calendar, Settings, Info, History } from "lucide-react";

interface HeaderProps {
  aiEnabled: boolean;
  historyCount: number;
  onOpenAiSettings: () => void;
  onOpenArchitecture: () => void;
  onOpenHistory: () => void;
}

export const Header: React.FC<HeaderProps> = ({
  aiEnabled,
  historyCount,
  onOpenAiSettings,
  onOpenArchitecture,
  onOpenHistory
}) => {
  return (
    <header className="border-b border-zinc-800/80 bg-zinc-950/70 backdrop-blur-md sticky top-0 z-40">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between">
        <div className="flex items-center space-x-3">
          <div className="w-9 h-9 rounded-lg bg-gradient-to-tr from-emerald-600 to-cyan-500 flex items-center justify-center shadow-lg shadow-emerald-500/10">
            <Calendar className="w-5 h-5 text-white" />
          </div>
          <div>
            <div className="flex items-center space-x-2">
              <span className="font-semibold text-zinc-100 tracking-tight whitespace-nowrap text-base sm:text-lg">
                Chaos-to-Calendar
              </span>
              <span className="hidden sm:inline-flex text-[10px] font-mono font-medium px-2 py-0.5 rounded-full bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
                v2.0
              </span>
            </div>
            <p className="text-xs text-zinc-400 hidden sm:block">
              Messy notes & brain dumps → prioritized tasks & RFC 5545 .ics calendar events
            </p>
          </div>
        </div>

        <div className="flex items-center space-x-2">
          <div className="hidden sm:flex items-center space-x-1.5 px-2.5 py-1 rounded-md bg-zinc-900 border border-zinc-800 text-xs text-zinc-300">
            <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse"></span>
            <span className="font-mono text-[11px]">Client-side .ICS</span>
          </div>

          <button
            type="button"
            onClick={onOpenHistory}
            aria-label="Extraction History"
            className="flex items-center space-x-1.5 px-2.5 py-1.5 rounded-md bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 hover:border-emerald-500/40 text-xs text-zinc-200 hover:text-emerald-300 transition-colors cursor-pointer"
            title="Local Extraction History"
          >
            <History className="w-3.5 h-3.5 text-emerald-400" />
            <span className="hidden sm:inline font-medium text-[11px]">History</span>
            {historyCount > 0 && (
              <span className="text-[10px] font-mono px-1.5 py-0.2 rounded-full bg-zinc-800 text-zinc-300">
                {historyCount}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={onOpenArchitecture}
            aria-label="Architecture & Privacy"
            className="flex items-center space-x-1.5 px-2.5 py-1.5 rounded-md bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 hover:border-cyan-500/40 text-xs text-cyan-300 hover:text-cyan-200 transition-colors cursor-pointer"
            title="Interactive Walkthrough, Privacy Architecture & Honest Limits"
          >
            <Info className="w-3.5 h-3.5 text-cyan-400" />
            <span className="hidden sm:inline font-medium text-[11px]">Architecture</span>
          </button>

          <button
            type="button"
            onClick={onOpenAiSettings}
            aria-label="AI Settings"
            className="flex items-center space-x-1.5 px-2.5 py-1.5 rounded-md bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 hover:border-zinc-700 text-xs text-zinc-200 transition-colors cursor-pointer"
            title="Configure Bring Your Own Key (BYOK) AI settings"
          >
            <span
              className={`w-2 h-2 rounded-full ${
                aiEnabled ? "bg-emerald-400" : "bg-zinc-600"
              }`}
            />
            <Settings className="w-3.5 h-3.5 text-zinc-400" />
            <span className="hidden sm:inline font-medium text-[11px]">AI Settings</span>
          </button>
        </div>
      </div>
    </header>
  );
};

