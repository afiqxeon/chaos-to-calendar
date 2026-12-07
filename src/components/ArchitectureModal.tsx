import React, { useEffect } from "react";
import { X, Zap, ShieldCheck, AlertTriangle, Info, Compass } from "lucide-react";

interface ArchitectureModalProps {
  isOpen: boolean;
  onClose: () => void;
  onStartDemo: () => void;
}

export const ArchitectureModal: React.FC<ArchitectureModalProps> = ({
  isOpen,
  onClose,
  onStartDemo
}) => {
  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        onClose();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const handleLaunchDemo = () => {
    onClose();
    onStartDemo();
  };

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm animate-fadeIn"
    >
      <div
        onClick={e => e.stopPropagation()}
        className="w-full max-w-2xl max-h-[85vh] flex flex-col bg-zinc-900 border border-zinc-800 rounded-2xl shadow-2xl overflow-hidden"
      >
        {/* Header */}
        <div className="shrink-0 flex items-center justify-between px-5 py-4 border-b border-zinc-800">
          <div className="flex items-center space-x-2 min-w-0">
            <Info className="w-4 h-4 text-cyan-400 flex-shrink-0" />
            <h2 className="text-sm font-semibold text-zinc-100 leading-snug pr-2">
              Architecture &amp; Privacy
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded-md text-zinc-400 hover:text-zinc-100 hover:bg-zinc-800 transition-colors cursor-pointer flex-shrink-0"
            title="Close (Esc)"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 p-5 space-y-5 overflow-y-auto overscroll-contain text-xs leading-relaxed">
          {/* A. Quick Interactive Walkthrough */}
          <section className="space-y-2">
            <div className="flex items-center space-x-2 text-cyan-300 font-semibold">
              <Compass className="w-4 h-4 text-cyan-400" />
              <h3>A. Quick Interactive Walkthrough</h3>
            </div>
            <ol className="space-y-1.5 pl-4 list-decimal text-zinc-300 bg-zinc-950/70 border border-zinc-800/80 rounded-xl p-3.5 pl-7">
              <li>
                Click <strong className="text-cyan-300">&quot;Try Live Demo&quot;</strong> to instantly load realistic meeting notes + 2 masked PII items + 1 schedule conflict (0ms, no API key required).
              </li>
              <li>
                Inspect the <strong className="text-zinc-100">Visual Mini-Timeline</strong> on the conflicting card, then click <strong className="text-amber-300">&quot;Move to Next Free Slot&quot;</strong> to shift the event into an open slot.
              </li>
              <li>
                Click any task or event title/time for <strong className="text-zinc-100">Quick-Edit Inline</strong>, then click <strong className="text-emerald-300">Export All (.ics)</strong> to download a standard RFC 5545 calendar file.
              </li>
              <li className="text-zinc-400">
                <em>(Optional)</em> Click <strong className="text-zinc-200">AI Settings</strong> to enter your own API key (BYOK) and try <strong className="text-zinc-200">Attach Image</strong> (Vision AI).
              </li>
            </ol>
          </section>

          {/* B. Privacy-First Architecture */}
          <section className="space-y-2">
            <div className="flex items-center space-x-2 text-emerald-300 font-semibold">
              <ShieldCheck className="w-4 h-4 text-emerald-400" />
              <h3>B. Privacy-First Architecture</h3>
            </div>
            <ul className="space-y-2 bg-zinc-950/70 border border-zinc-800/80 rounded-xl p-3.5 text-zinc-300">
              <li>
                <strong className="text-zinc-100">On-Device PII Scrubber:</strong> Emails and phone numbers are masked locally in the browser (<code className="text-cyan-300 font-mono">[EMAIL_1]</code>, <code className="text-cyan-300 font-mono">[PHONE_1]</code>) before text is sent to an LLM, then restored automatically on the client.
              </li>
              <li>
                <strong className="text-zinc-100">Zero-OAuth &amp; Automatic Conflict Detection:</strong> Internal overlap &amp; Local History conflict detection plus <code className="text-emerald-300 font-mono">.ics</code> generation run 100% in browser memory with zero calendar login. An optional Private iCal URL can be synced via a stateless, SSRF-protected proxy (<code className="text-cyan-300 font-mono">/api/ical-proxy</code>).
              </li>
              <li>
                <strong className="text-zinc-100">Hybrid BYOK + Offline Fallback:</strong> API keys are stored locally in browser <code className="font-mono text-zinc-200">localStorage</code>; if offline or rate-limited, text notes still process locally via the deterministic Rule Engine.
              </li>
            </ul>
          </section>

          {/* C. Honest Limits */}
          <section className="space-y-2">
            <div className="flex items-center space-x-2 text-amber-300 font-semibold">
              <AlertTriangle className="w-4 h-4 text-amber-400" />
              <h3>C. Honest Limits</h3>
            </div>
            <ul className="space-y-2 bg-zinc-950/70 border border-amber-500/20 rounded-xl p-3.5 text-zinc-300">
              <li>
                <strong className="text-zinc-100">Voice Memo:</strong> Relies on the browser&apos;s built-in Web Speech API (reliable in Chrome/Edge; limited in Firefox/Safari).
              </li>
              <li>
                <strong className="text-zinc-100">Attach Image:</strong> Requires AI Mode enabled (BYOK or Demo Mode); does not run in Offline Rule Mode.
              </li>
              <li>
                <strong className="text-zinc-100">Calendar Sync:</strong> Intentionally <em>one-way</em> via <code className="font-mono text-zinc-200">.ics</code> export (RFC 5545) for privacy—no automatic two-way OAuth sync to Google/Outlook.
              </li>
              <li>
                <strong className="text-zinc-100">Offline Rule Engine:</strong> Best suited for standard English date/time patterns and common formats; longer mixed-language notes are more accurate in AI Mode.
              </li>
            </ul>
          </section>
        </div>

        {/* Footer */}
        <div className="shrink-0 flex items-center justify-between gap-3 px-5 py-3.5 border-t border-zinc-800 bg-zinc-950/60">
          <span className="hidden sm:block text-[11px] font-mono text-zinc-500">
            Press Esc or click outside to close
          </span>
          <button
            type="button"
            onClick={handleLaunchDemo}
            className="w-full sm:w-auto inline-flex items-center justify-center space-x-1.5 text-xs font-semibold px-4 py-2.5 sm:py-2 rounded-lg bg-cyan-600 hover:bg-cyan-500 text-white transition-colors cursor-pointer shadow-lg shadow-cyan-600/20 whitespace-nowrap"
          >
            <Zap className="w-3.5 h-3.5 flex-shrink-0" />
            <span>Try Live Demo</span>
          </button>
        </div>
      </div>
    </div>
  );
};
