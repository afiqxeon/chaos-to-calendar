import React, { useEffect, useState } from "react";
import { X, Eye, EyeOff, KeyRound, CheckCircle2, AlertCircle, ExternalLink, Trash2, Loader2, Shield } from "lucide-react";
import { AiProvider, AiSettings, DEFAULT_PROVIDER_MODELS } from "../lib/aiSettings";

interface AiSettingsModalProps {
  isOpen: boolean;
  onClose: () => void;
  appMode: "demo" | "production";
  initialSettings: AiSettings | null;
  onSave: (settings: AiSettings) => void;
  onClear: () => void;
}

export const AiSettingsModal: React.FC<AiSettingsModalProps> = ({
  isOpen,
  onClose,
  appMode,
  initialSettings,
  onSave,
  onClear
}) => {
  const [provider, setProvider] = useState<AiProvider>(initialSettings?.provider || "gemini");
  const [apiKey, setApiKey] = useState<string>(initialSettings?.apiKey || "");
  const [model, setModel] = useState<string>(initialSettings?.model || "");
  const [showKey, setShowKey] = useState<boolean>(false);
  const [isTesting, setIsTesting] = useState<boolean>(false);
  const [testStatus, setTestStatus] = useState<{ ok: boolean; message: string } | null>(null);

  useEffect(() => {
    if (isOpen) {
      setProvider(initialSettings?.provider || "gemini");
      setApiKey(initialSettings?.apiKey || "");
      setModel(initialSettings?.model || "");
      setShowKey(false);
      setTestStatus(null);
    }
  }, [isOpen, initialSettings]);

  if (!isOpen) return null;

  const handleTestConnection = async () => {
    const trimmedKey = apiKey.trim();
    if (!trimmedKey) {
      setTestStatus({ ok: false, message: "Masukkan API key terlebih dahulu." });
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
        setTestStatus({
          ok: true,
          message: `Koneksi berhasil (${data.provider} · ${data.model}).`
        });
      } else {
        setTestStatus({
          ok: false,
          message: data.error || `Gagal terhubung (${res.status}).`
        });
      }
    } catch {
      setTestStatus({
        ok: false,
        message: "Tidak dapat menghubungi server lokal untuk test connection."
      });
    } finally {
      setIsTesting(false);
    }
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedKey = apiKey.trim();
    if (!trimmedKey) {
      setTestStatus({ ok: false, message: "API key tidak boleh kosong saat menyimpan." });
      return;
    }
    onSave({
      provider,
      apiKey: trimmedKey,
      model: model.trim() || undefined
    });
    onClose();
  };

  const handleClear = () => {
    setApiKey("");
    setModel("");
    setTestStatus(null);
    onClear();
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm animate-fadeIn">
      <div className="w-full max-w-md bg-zinc-900 border border-zinc-800 rounded-2xl shadow-2xl overflow-hidden">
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

        <form onSubmit={handleSave} className="p-5 space-y-4">
          <div
            className={`px-3 py-2 rounded-lg border text-[11px] leading-relaxed ${
              appMode === "demo"
                ? "bg-emerald-500/10 border-emerald-500/25 text-emerald-300"
                : "bg-amber-500/10 border-amber-500/25 text-amber-300"
            }`}
          >
            {appMode === "demo"
              ? "Demo Mode: Server AI aktif secara default. Anda tetap bisa mengisi API key sendiri untuk override."
              : "Production Mode: Masukkan API key Anda sendiri (BYOK) untuk mengaktifkan AI Mode & Attach Image."}
          </div>

          <div className="space-y-1.5">
            <label className="block text-xs font-medium text-zinc-300">Provider</label>
            <select
              value={provider}
              onChange={e => {
                setProvider(e.target.value as AiProvider);
                setTestStatus(null);
              }}
              className="w-full bg-zinc-950 border border-zinc-800 focus:border-emerald-500/60 rounded-lg px-3 py-2 text-xs text-zinc-100 focus:outline-none"
            >
              <option value="gemini">Google Gemini</option>
              <option value="openai">OpenAI</option>
              <option value="anthropic">Anthropic Claude</option>
            </select>
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <label className="block text-xs font-medium text-zinc-300">API Key</label>
              {provider === "gemini" && (
                <a
                  href="https://aistudio.google.com/apikey"
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center space-x-1 text-[11px] text-cyan-400 hover:text-cyan-300 transition-colors"
                >
                  <span>Get Gemini Key (AI Studio)</span>
                  <ExternalLink className="w-3 h-3" />
                </a>
              )}
            </div>
            <div className="relative">
              <input
                type={showKey ? "text" : "password"}
                value={apiKey}
                onChange={e => {
                  setApiKey(e.target.value);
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
            <label className="block text-xs font-medium text-zinc-300">Model (Opsional)</label>
            <input
              type="text"
              value={model}
              onChange={e => setModel(e.target.value)}
              placeholder={DEFAULT_PROVIDER_MODELS[provider]}
              className="w-full bg-zinc-950 border border-zinc-800 focus:border-emerald-500/60 rounded-lg px-3 py-2 text-xs font-mono text-zinc-100 placeholder-zinc-600 focus:outline-none"
            />
          </div>

          <div className="flex items-start space-x-2 p-2.5 rounded-lg bg-zinc-950/70 border border-zinc-800/80 text-[11px] text-zinc-400">
            <Shield className="w-3.5 h-3.5 text-emerald-400 flex-shrink-0 mt-0.5" />
            <span>
              API key disimpan lokal di browser Anda (localStorage) dan tidak pernah disimpan di server.
            </span>
          </div>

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
                type="submit"
                className="text-xs font-medium px-3.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white transition-colors cursor-pointer shadow-sm"
              >
                Save
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
};
