import React, { useEffect, useMemo, useRef, useState } from "react";
import { X, Eye, EyeOff, KeyRound, CheckCircle2, AlertCircle, ExternalLink, Trash2, Loader2, Shield, ChevronDown, Check, RefreshCw, CalendarCheck2 } from "lucide-react";
import { AiProvider, AiSettings } from "../lib/aiSettings";
import { parseExistingIcs } from "../utils/conflict";

const PROVIDER_OPTIONS: Array<{
  value: AiProvider;
  label: string;
  keyLabel: string;
  keyUrl: string;
}> = [
  {
    value: "gemini",
    label: "Google Gemini",
    keyLabel: "Get Gemini Key (AI Studio)",
    keyUrl: "https://aistudio.google.com/apikey"
  },
  {
    value: "openai",
    label: "OpenAI",
    keyLabel: "Get OpenAI Key",
    keyUrl: "https://platform.openai.com/api-keys"
  },
  {
    value: "anthropic",
    label: "Anthropic Claude",
    keyLabel: "Get Claude Key (Console)",
    keyUrl: "https://console.anthropic.com/settings/keys"
  }
];

const CURATED_MODELS: Record<AiProvider, string[]> = {
  gemini: ["gemini-3.5-flash-lite", "gemini-flash-lite-latest"],
  openai: ["gpt-4o-mini", "gpt-4o", "gpt-4.1-mini"],
  anthropic: ["claude-3-5-sonnet-20241022", "claude-3-5-haiku-20241022"]
};

interface AiSettingsModalProps {
  isOpen: boolean;
  onClose: () => void;
  appMode: "demo" | "production";
  initialSettings: AiSettings | null;
  initialIcalUrl: string;
  onSave: (settings: AiSettings) => void;
  onClear: () => void;
  onSaveIcalUrl: (url: string) => void;
  onClearIcalUrl: () => void;
}

export const AiSettingsModal: React.FC<AiSettingsModalProps> = ({
  isOpen,
  onClose,
  appMode,
  initialSettings,
  initialIcalUrl,
  onSave,
  onClear,
  onSaveIcalUrl,
  onClearIcalUrl
}) => {
  const [provider, setProvider] = useState<AiProvider>(initialSettings?.provider || "gemini");
  const [apiKey, setApiKey] = useState<string>(initialSettings?.apiKey || "");
  const [model, setModel] = useState<string>(initialSettings?.model || "");
  const [showKey, setShowKey] = useState<boolean>(false);
  const [providerDropdownOpen, setProviderDropdownOpen] = useState<boolean>(false);
  const [modelDropdownOpen, setModelDropdownOpen] = useState<boolean>(false);
  const [fetchedModels, setFetchedModels] = useState<string[]>([]);
  const [isFetchingModels, setIsFetchingModels] = useState<boolean>(false);
  const [isCustomModelMode, setIsCustomModelMode] = useState<boolean>(false);
  const [isTesting, setIsTesting] = useState<boolean>(false);
  const [isSaved, setIsSaved] = useState<boolean>(false);
  const [saveNotice, setSaveNotice] = useState<string | null>(null);
  const [testStatus, setTestStatus] = useState<{ ok: boolean; message: string } | null>(null);
  const [icalUrlInput, setIcalUrlInput] = useState<string>(initialIcalUrl || "");
  const [isTestingIcal, setIsTestingIcal] = useState<boolean>(false);
  const [icalStatus, setIcalStatus] = useState<{ ok: boolean; message: string } | null>(null);
  const providerDropdownRef = useRef<HTMLDivElement>(null);
  const modelDropdownRef = useRef<HTMLDivElement>(null);
  const wasOpenRef = useRef<boolean>(false);
  const saveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    if (isOpen && !wasOpenRef.current) {
      const initProvider = initialSettings?.provider || "gemini";
      const curated = CURATED_MODELS[initProvider];
      const savedModel = initialSettings?.model?.trim() || "";
      setProvider(initProvider);
      setApiKey(initialSettings?.apiKey || "");
      setModel(savedModel || curated[0]);
      setIsCustomModelMode(false);
      setFetchedModels([]);
      setShowKey(false);
      setProviderDropdownOpen(false);
      setModelDropdownOpen(false);
      setIsSaved(false);
      setSaveNotice(null);
      setTestStatus(null);
      setIcalUrlInput(initialIcalUrl || "");
      setIcalStatus(null);
    }
    wasOpenRef.current = isOpen;
  }, [isOpen, initialSettings, initialIcalUrl]);

  useEffect(() => {
    return () => {
      if (saveTimerRef.current) {
        clearTimeout(saveTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (!providerDropdownOpen && !modelDropdownOpen) return;
    const handleClickOutside = (event: MouseEvent) => {
      if (
        providerDropdownOpen &&
        providerDropdownRef.current &&
        !providerDropdownRef.current.contains(event.target as Node)
      ) {
        setProviderDropdownOpen(false);
      }
      if (
        modelDropdownOpen &&
        modelDropdownRef.current &&
        !modelDropdownRef.current.contains(event.target as Node)
      ) {
        setModelDropdownOpen(false);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setProviderDropdownOpen(false);
        setModelDropdownOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    window.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [providerDropdownOpen, modelDropdownOpen]);

  const activeProviderOption =
    PROVIDER_OPTIONS.find(opt => opt.value === provider) || PROVIDER_OPTIONS[0];

  const mergedModels = useMemo(() => {
    const base = fetchedModels.length > 0 ? fetchedModels : CURATED_MODELS[provider];
    const trimmed = model.trim();
    if (!isCustomModelMode && trimmed && !base.includes(trimmed)) {
      return [trimmed, ...base];
    }
    return base;
  }, [provider, fetchedModels, model, isCustomModelMode]);

  const fetchModels = async (targetProvider = provider, targetKey = apiKey.trim()) => {
    if (!targetKey) return;
    setIsFetchingModels(true);
    const payload = JSON.stringify({ provider: targetProvider, apiKey: targetKey });

    try {
      let res: Response;
      try {
        res = await fetch("/api/models", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: payload
        });
        if (!res.ok && res.status >= 500) {
          res = await fetch("http://127.0.0.1:3001/api/models", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: payload
          });
        }
      } catch {
        res = await fetch("http://127.0.0.1:3001/api/models", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: payload
        });
      }

      const data = await res.json().catch(() => ({}));
      if (res.ok && data.ok && Array.isArray(data.models)) {
        setFetchedModels(data.models);
        setIsCustomModelMode(false);
        if (data.models.length > 0 && (!model || !data.models.includes(model))) {
          setModel(data.models[0]);
        }
      }
    } catch {
      // Silently keep curated models if model list fetch fails
    } finally {
      setIsFetchingModels(false);
    }
  };

  if (!isOpen) return null;

  const handleTestConnection = async () => {
    const trimmedKey = apiKey.trim();
    if (!trimmedKey) {
      setTestStatus({ ok: false, message: "Please enter an API key first." });
      return;
    }

    setIsTesting(true);
    setTestStatus(null);

    const payload = JSON.stringify({
      provider,
      apiKey: trimmedKey,
      ...(model.trim() ? { model: model.trim() } : {})
    });

    try {
      let res: Response;
      try {
        res = await fetch("/api/test-connection", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: payload
        });
        if (!res.ok && res.status >= 500) {
          res = await fetch("http://127.0.0.1:3001/api/test-connection", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: payload
          });
        }
      } catch {
        res = await fetch("http://127.0.0.1:3001/api/test-connection", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: payload
        });
      }

      const data = await res.json().catch(() => ({}));
      if (res.ok && data.ok) {
        const models: string[] = Array.isArray(data.models) ? data.models : [];
        const recommended: string = data.recommendedModel || CURATED_MODELS[provider][0];
        setIsCustomModelMode(false);
        if (models.length > 0) {
          setFetchedModels(models);
          if (!model || !models.includes(model)) {
            setModel(recommended);
          }
        }
        setTestStatus({
          ok: true,
          message: `Connected! Loaded ${models.length} available ${models.length === 1 ? "model" : "models"}.`
        });
      } else {
        setTestStatus({
          ok: false,
          message: data.error || `Connection failed (${res.status}).`
        });
      }
    } catch {
      setTestStatus({
        ok: false,
        message: "Unable to reach the local server to test connection."
      });
    } finally {
      setIsTesting(false);
    }
  };

  const handleSave = () => {
    const trimmedKey = apiKey.trim();
    if (!trimmedKey) {
      onClear();
      setIsSaved(false);
      setSaveNotice(null);
      setTestStatus({ ok: true, message: "Empty API key — cleared saved settings from browser." });
      return;
    }
    const freshSettings: AiSettings = {
      provider,
      apiKey: trimmedKey,
      model: model.trim() || undefined
    };
    onSave(freshSettings);
    setIsSaved(true);
    setSaveNotice("Settings saved to browser.");
    if (saveTimerRef.current) {
      clearTimeout(saveTimerRef.current);
    }
    saveTimerRef.current = setTimeout(() => {
      setIsSaved(false);
    }, 2500);
  };

  const handleClear = () => {
    setApiKey("");
    setModel("");
    setSaveNotice(null);
    setIsSaved(false);
    setTestStatus(null);
    onClear();
    onClose();
  };

  const handleTestAndSaveIcal = async () => {
    const trimmed = icalUrlInput.trim();
    if (!trimmed) {
      setIcalStatus({ ok: false, message: "Please enter a Private iCal URL (.ics) first." });
      return;
    }

    setIsTestingIcal(true);
    setIcalStatus(null);
    try {
      const payload = JSON.stringify({ url: trimmed });
      let res: Response;
      try {
        res = await fetch("/api/ical-proxy", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: payload
        });
        if (!res.ok && res.status >= 500) {
          res = await fetch("http://127.0.0.1:3001/api/ical-proxy", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: payload
          });
        }
      } catch {
        res = await fetch("http://127.0.0.1:3001/api/ical-proxy", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: payload
        });
      }

      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setIcalStatus({
          ok: false,
          message: data.error || `Failed to fetch iCal feed (${res.status}).`
        });
        return;
      }

      const icsText = typeof data.icsText === "string" ? data.icsText : "";
      if (!icsText.includes("BEGIN:VCALENDAR")) {
        setIcalStatus({
          ok: false,
          message: "URL did not return a valid RFC 5545 .ics calendar feed."
        });
        return;
      }

      const parsed = parseExistingIcs(icsText);
      onSaveIcalUrl(trimmed);
      setIcalStatus({
        ok: true,
        message: `Connected — ${parsed.length} event${parsed.length === 1 ? "" : "s"} found & saved locally.`
      });
    } catch {
      setIcalStatus({
        ok: false,
        message: "Unable to reach the local server to test the iCal URL."
      });
    } finally {
      setIsTestingIcal(false);
    }
  };

  const handleClearIcal = () => {
    setIcalUrlInput("");
    setIcalStatus({ ok: true, message: "Cleared Private iCal URL from browser." });
    onClearIcalUrl();
  };

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm animate-fadeIn"
    >
      <div
        onClick={e => e.stopPropagation()}
        className="w-full max-w-md max-h-[85vh] overflow-y-auto overscroll-contain bg-zinc-900 border border-zinc-800 rounded-2xl shadow-2xl"
      >
        <div className="flex items-center justify-between px-5 py-4 border-b border-zinc-800">
          <div className="flex items-center space-x-2">
            <KeyRound className="w-4 h-4 text-emerald-400" />
            <h2 className="text-sm font-semibold text-zinc-100">AI Settings (BYOK)</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded-md text-zinc-400 hover:text-zinc-100 hover:bg-zinc-800 transition-colors cursor-pointer"
            title="Close"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={e => e.preventDefault()} className="p-5 space-y-4">
          <div
            className={`px-3 py-2 rounded-lg border text-[11px] leading-relaxed ${
              appMode === "demo"
                ? "bg-emerald-500/10 border-emerald-500/25 text-emerald-300"
                : "bg-amber-500/10 border-amber-500/25 text-amber-300"
            }`}
          >
            {appMode === "demo"
              ? "Demo Mode: Server AI is enabled by default. You can still add your own API key to override."
              : "Production Mode: Enter your own API key (BYOK) to enable AI Mode & Attach Image."}
          </div>

          <div className="space-y-1.5">
            <label className="block text-xs font-medium text-zinc-300">Provider</label>
            <div className="relative" ref={providerDropdownRef}>
              <button
                type="button"
                onClick={() => setProviderDropdownOpen(prev => !prev)}
                className="w-full flex items-center justify-between bg-zinc-950 border border-zinc-800 hover:border-zinc-700 focus:border-emerald-500/60 rounded-lg px-3 py-2 text-xs text-zinc-100 focus:outline-none cursor-pointer transition-colors"
                aria-haspopup="listbox"
                aria-expanded={providerDropdownOpen}
              >
                <span>{activeProviderOption.label}</span>
                <ChevronDown
                  className={`w-3.5 h-3.5 text-zinc-400 transition-transform duration-150 ${
                    providerDropdownOpen ? "rotate-180" : ""
                  }`}
                />
              </button>

              {providerDropdownOpen && (
                <ul
                  role="listbox"
                  className="absolute left-0 right-0 top-full mt-1.5 z-50 bg-zinc-950 border border-zinc-800 rounded-xl shadow-2xl p-1 space-y-0.5"
                >
                  {PROVIDER_OPTIONS.map(opt => {
                    const isSelected = opt.value === provider;
                    return (
                      <li key={opt.value}>
                        <button
                          type="button"
                          role="option"
                          aria-selected={isSelected}
                          onClick={() => {
                            setProvider(opt.value);
                            setFetchedModels([]);
                            setIsCustomModelMode(false);
                            setModel(CURATED_MODELS[opt.value][0]);
                            setProviderDropdownOpen(false);
                            setModelDropdownOpen(false);
                            setSaveNotice(null);
                            setTestStatus(null);
                          }}
                          className={`w-full flex items-center justify-between px-3 py-2 rounded-lg text-xs text-left transition-colors cursor-pointer ${
                            isSelected
                              ? "bg-zinc-900 text-emerald-300 font-medium"
                              : "text-zinc-300 hover:bg-zinc-900/70 hover:text-zinc-100"
                          }`}
                        >
                          <span>{opt.label}</span>
                          {isSelected && <Check className="w-3.5 h-3.5 text-emerald-400" />}
                        </button>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <label className="block text-xs font-medium text-zinc-300">API Key</label>
              <a
                href={activeProviderOption.keyUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center space-x-1 text-[11px] text-cyan-400 hover:text-cyan-300 transition-colors whitespace-nowrap"
              >
                <span>{activeProviderOption.keyLabel}</span>
                <ExternalLink className="w-3 h-3" />
              </a>
            </div>
            <div className="relative">
              <input
                type={showKey ? "text" : "password"}
                value={apiKey}
                onChange={e => {
                  setApiKey(e.target.value);
                  if (saveNotice) setSaveNotice(null);
                  if (testStatus) setTestStatus(null);
                }}
                placeholder="Paste your API key..."
                autoComplete="off"
                className="w-full bg-zinc-950 border border-zinc-800 focus:border-emerald-500/60 rounded-lg pl-3 pr-9 py-2 text-xs font-mono text-zinc-100 placeholder-zinc-600 focus:outline-none"
              />
              <button
                type="button"
                onClick={() => setShowKey(prev => !prev)}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-zinc-400 hover:text-zinc-200 cursor-pointer"
                title={showKey ? "Hide API key" : "Show API key"}
              >
                {showKey ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
              </button>
            </div>
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <label className="block text-xs font-medium text-zinc-300">Model (Optional)</label>
              <button
                type="button"
                onClick={() => fetchModels()}
                disabled={!apiKey.trim() || isFetchingModels}
                title={
                  !apiKey.trim()
                    ? "Enter an API key first to fetch available models"
                    : "Refresh available models from provider"
                }
                className="inline-flex items-center space-x-1 text-[11px] text-cyan-400 hover:text-cyan-300 disabled:text-zinc-600 disabled:cursor-not-allowed transition-colors cursor-pointer"
              >
                <RefreshCw className={`w-3 h-3 ${isFetchingModels ? "animate-spin" : ""}`} />
                <span>Refresh Models</span>
              </button>
            </div>

            <div className="relative" ref={modelDropdownRef}>
              <button
                type="button"
                onClick={() => setModelDropdownOpen(prev => !prev)}
                className="w-full flex items-center justify-between bg-zinc-950 border border-zinc-800 hover:border-zinc-700 focus:border-emerald-500/60 rounded-lg px-3 py-2 text-xs font-mono text-zinc-100 focus:outline-none cursor-pointer transition-colors"
                aria-haspopup="listbox"
                aria-expanded={modelDropdownOpen}
              >
                <span className="truncate">
                  {isCustomModelMode
                    ? model || "Custom model ID..."
                    : model || CURATED_MODELS[provider][0]}
                </span>
                <ChevronDown
                  className={`w-3.5 h-3.5 text-zinc-400 flex-shrink-0 transition-transform duration-150 ${
                    modelDropdownOpen ? "rotate-180" : ""
                  }`}
                />
              </button>

              {modelDropdownOpen && (
                <ul
                  role="listbox"
                  className="absolute left-0 right-0 top-full mt-1.5 z-50 max-h-56 overflow-y-auto bg-zinc-950 border border-zinc-800 rounded-xl shadow-2xl p-1 space-y-0.5"
                >
                  {mergedModels.map((modelId, idx) => {
                    const isSelected = !isCustomModelMode && model === modelId;
                    const isRecommended = idx === 0;
                    return (
                      <li key={modelId}>
                        <button
                          type="button"
                          role="option"
                          aria-selected={isSelected}
                          onClick={() => {
                            setIsCustomModelMode(false);
                            setModel(modelId);
                            setModelDropdownOpen(false);
                            if (saveNotice) setSaveNotice(null);
                          }}
                          className={`w-full flex items-center justify-between gap-2 px-3 py-2 rounded-lg text-xs font-mono text-left transition-colors cursor-pointer ${
                            isSelected
                              ? "bg-zinc-900 text-emerald-300 font-medium"
                              : "text-zinc-300 hover:bg-zinc-900/70 hover:text-zinc-100"
                          }`}
                        >
                          <span className="flex items-center space-x-2 min-w-0">
                            <span className="truncate">{modelId}</span>
                            {isRecommended && (
                              <span className="text-[9px] font-sans font-semibold px-1.5 py-0.5 rounded bg-emerald-500/15 text-emerald-400 border border-emerald-500/30 flex-shrink-0">
                                Recommended
                              </span>
                            )}
                          </span>
                          {isSelected && <Check className="w-3.5 h-3.5 text-emerald-400 flex-shrink-0" />}
                        </button>
                      </li>
                    );
                  })}

                  <li className="pt-0.5 border-t border-zinc-800/80">
                    <button
                      type="button"
                      role="option"
                      aria-selected={isCustomModelMode}
                      onClick={() => {
                        setIsCustomModelMode(true);
                        if (CURATED_MODELS[provider].includes(model)) {
                          setModel("");
                        }
                        setModelDropdownOpen(false);
                      }}
                      className={`w-full flex items-center justify-between px-3 py-2 rounded-lg text-xs text-left transition-colors cursor-pointer ${
                        isCustomModelMode
                          ? "bg-zinc-900 text-cyan-300 font-medium"
                          : "text-zinc-400 hover:bg-zinc-900/70 hover:text-zinc-200"
                      }`}
                    >
                      <span>Custom model ID...</span>
                      {isCustomModelMode && <Check className="w-3.5 h-3.5 text-cyan-400 flex-shrink-0" />}
                    </button>
                  </li>
                </ul>
              )}
            </div>

            {isCustomModelMode && (
              <input
                type="text"
                value={model}
                onChange={e => setModel(e.target.value)}
                placeholder={`Enter custom model ID (e.g. ${CURATED_MODELS[provider][0]})`}
                autoFocus
                className="w-full mt-1.5 bg-zinc-950 border border-zinc-800 focus:border-cyan-500/60 rounded-lg px-3 py-1.5 text-xs font-mono text-zinc-100 placeholder-zinc-600 focus:outline-none"
              />
            )}
          </div>

          <div className="flex items-start space-x-2 p-2.5 rounded-lg bg-zinc-950/70 border border-zinc-800/80 text-[11px] text-zinc-400">
            <Shield className="w-3.5 h-3.5 text-emerald-400 flex-shrink-0 mt-0.5" />
            <span>
              API keys are stored locally in your browser (localStorage) and are never saved on the server.
            </span>
          </div>

          {saveNotice && (
            <div className="flex items-start space-x-2 p-2.5 rounded-lg border text-xs bg-emerald-500/10 border-emerald-500/30 text-emerald-300">
              <CheckCircle2 className="w-4 h-4 text-emerald-400 flex-shrink-0 mt-0.5" />
              <span>{saveNotice}</span>
            </div>
          )}

          {testStatus && (
            <div
              className={`flex items-start space-x-2 p-2.5 rounded-lg border text-xs ${
                testStatus.ok
                  ? "bg-emerald-500/10 border-emerald-500/30 text-emerald-300"
                  : "bg-rose-500/10 border-rose-500/30 text-rose-300"
              }`}
            >
              {testStatus.ok ? (
                <CheckCircle2 className="w-4 h-4 text-emerald-400 flex-shrink-0 mt-0.5" />
              ) : (
                <AlertCircle className="w-4 h-4 text-rose-400 flex-shrink-0 mt-0.5" />
              )}
              <span>{testStatus.message}</span>
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-zinc-800">
            <button
              type="button"
              onClick={handleClear}
              className="inline-flex items-center space-x-1 text-xs font-medium px-2.5 py-1.5 rounded-lg text-rose-400 hover:text-rose-300 hover:bg-rose-500/10 transition-colors cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>Clear Key</span>
            </button>

            <div className="flex items-center space-x-2">
              <button
                type="button"
                onClick={handleTestConnection}
                disabled={isTesting}
                className="inline-flex items-center space-x-1.5 text-xs font-medium px-3 py-1.5 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-zinc-200 border border-zinc-700 transition-colors cursor-pointer disabled:opacity-60"
              >
                {isTesting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                <span>Test Connection</span>
              </button>

              <button
                type="button"
                onClick={handleSave}
                className="inline-flex items-center space-x-1 text-xs font-medium px-3.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white transition-colors cursor-pointer shadow-sm"
              >
                {isSaved ? (
                  <>
                    <Check className="w-3.5 h-3.5" />
                    <span>Saved ✓</span>
                  </>
                ) : (
                  <span>Save</span>
                )}
              </button>
            </div>
          </div>

          {/* Calendar Conflict Sync (Optional) */}
          <div className="pt-4 border-t border-zinc-800 space-y-2.5">
            <div className="flex items-center space-x-2">
              <CalendarCheck2 className="w-4 h-4 text-cyan-400" />
              <h3 className="text-xs font-semibold text-zinc-100">
                Calendar Conflict Sync (Optional)
              </h3>
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-medium text-zinc-300 block">
                Private iCal URL (.ics)
              </label>
              <input
                type="url"
                value={icalUrlInput}
                onChange={e => setIcalUrlInput(e.target.value)}
                placeholder="https://calendar.google.com/calendar/ical/.../basic.ics"
                className="w-full bg-zinc-950 border border-zinc-800 focus:border-cyan-500/60 rounded-lg px-3 py-2 text-xs font-mono text-zinc-100 placeholder-zinc-600 focus:outline-none"
              />
              <p className="text-[11px] text-zinc-400 leading-relaxed">
                Paste your secret <code className="text-zinc-300">.ics</code> address from{" "}
                <strong className="text-zinc-300">Google Calendar</strong> (Settings → Secret address in iCal format),{" "}
                <strong className="text-zinc-300">Outlook</strong> (Shared calendars → Publish), or{" "}
                <strong className="text-zinc-300">Apple Calendar</strong> (<code className="text-zinc-300">webcal://</code>). Stored locally in your browser and fetched statelessly.
              </p>
            </div>

            {icalStatus && (
              <div
                className={`flex items-start space-x-2 p-2.5 rounded-lg border text-xs ${
                  icalStatus.ok
                    ? "bg-emerald-500/10 border-emerald-500/30 text-emerald-300"
                    : "bg-rose-500/10 border-rose-500/30 text-rose-300"
                }`}
              >
                {icalStatus.ok ? (
                  <CheckCircle2 className="w-4 h-4 text-emerald-400 flex-shrink-0 mt-0.5" />
                ) : (
                  <AlertCircle className="w-4 h-4 text-rose-400 flex-shrink-0 mt-0.5" />
                )}
                <span>{icalStatus.message}</span>
              </div>
            )}

            <div className="flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={handleClearIcal}
                className="inline-flex items-center space-x-1 text-xs font-medium px-2.5 py-1.5 rounded-lg text-rose-400 hover:text-rose-300 hover:bg-rose-500/10 transition-colors cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Clear</span>
              </button>

              <button
                type="button"
                onClick={handleTestAndSaveIcal}
                disabled={isTestingIcal}
                className="inline-flex items-center space-x-1.5 text-xs font-medium px-3 py-1.5 rounded-lg bg-cyan-600/20 hover:bg-cyan-600/30 text-cyan-200 border border-cyan-500/40 transition-colors cursor-pointer disabled:opacity-60"
              >
                {isTestingIcal && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                <span>Test &amp; Save</span>
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
};
