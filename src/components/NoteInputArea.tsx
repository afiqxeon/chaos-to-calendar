import React, { useState, useRef, useEffect } from "react";
import { Sparkles, FileText, ArrowRight, AlertCircle, ChevronDown, Check, MessageSquare, Terminal, Mic, MicOff, Square, ImagePlus, X, Zap, RotateCcw, Briefcase, Receipt } from "lucide-react";
import { SAMPLE_PRESETS, SamplePreset } from "../utils/samples";

export type SupportedImageMimeType = "image/png" | "image/jpeg" | "image/webp";

const ALLOWED_IMAGE_MIME_TYPES: SupportedImageMimeType[] = ["image/png", "image/jpeg", "image/webp"];
const MAX_IMAGE_SIZE_BYTES = 4 * 1024 * 1024; // 4MB

interface NoteInputAreaProps {
  notes: string;
  setNotes: React.Dispatch<React.SetStateAction<string>>;
  aiEnabled: boolean;
  appMode: "demo" | "production";
  imageBase64: string | null;
  imageMimeType: SupportedImageMimeType | null;
  onImageChange: (base64: string | null, mimeType: SupportedImageMimeType | null) => void;
  onProcess: () => void;
  onTryDemo: () => void;
  onResetWorkspace: (onConfirmed?: () => void) => void;
  onSelectSample: (sampleText: string, onConfirmed?: () => void) => void;
  onVoiceStart: () => void;
  onConfirmResultReset: (action: () => void) => void;
  hasResults: boolean;
  isDemoUnmodified?: boolean;
  isLoading: boolean;
  validationError: string | null;
  setValidationError: (err: string | null) => void;
}

export const NoteInputArea: React.FC<NoteInputAreaProps> = ({
  notes,
  setNotes,
  aiEnabled,
  appMode,
  imageBase64,
  imageMimeType,
  onImageChange,
  onProcess,
  onTryDemo,
  onResetWorkspace,
  onSelectSample,
  onVoiceStart,
  onConfirmResultReset,
  hasResults,
  isDemoUnmodified = false,
  isLoading,
  validationError,
  setValidationError
}) => {
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const [selectedPresetId, setSelectedPresetId] = useState<string>("engineering-sync");
  const [isDragging, setIsDragging] = useState(false);
  const [isListening, setIsListening] = useState(false);
  const [isOnline, setIsOnline] = useState<boolean>(() =>
    typeof navigator !== "undefined" ? navigator.onLine : true
  );
  const dropdownRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const recognitionRef = useRef<any>(null);

  const isImageUploadDisabled = !isOnline || !aiEnabled;
  const hasWorkspaceData = Boolean(notes.trim() || imageBase64 || hasResults);

  useEffect(() => {
    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);
    window.addEventListener("online", handleOnline);
    window.addEventListener("offline", handleOffline);
    return () => {
      window.removeEventListener("online", handleOnline);
      window.removeEventListener("offline", handleOffline);
    };
  }, []);

  const SpeechRecognitionAPI =
    typeof window !== "undefined"
      ? (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition
      : null;
  const isSpeechSupported = Boolean(SpeechRecognitionAPI);

  const wordCount = notes.trim() ? notes.trim().split(/\s+/).length : 0;

  // Cleanup active speech recognition on unmount
  useEffect(() => {
    return () => {
      if (recognitionRef.current) {
        try {
          recognitionRef.current.abort();
        } catch {
          // Ignore abort errors during unmount
        }
        recognitionRef.current = null;
      }
    };
  }, []);

  // Close dropdown on outside click
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
        setDropdownOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const stopActiveVoice = () => {
    if (isListening || recognitionRef.current) {
      setIsListening(false);
      const activeRecognition = recognitionRef.current;
      recognitionRef.current = null;
      if (activeRecognition) {
        try {
          activeRecognition.stop();
        } catch {
          try {
            activeRecognition.abort();
          } catch {
            // Ignore cleanup errors
          }
        }
      }
    }
  };

  const handleSelectPreset = (preset: SamplePreset) => {
    setDropdownOpen(false);
    onSelectSample(preset.content, () => {
      stopActiveVoice();
      setSelectedPresetId(preset.id);
    });
  };

  const handleClear = () => {
    onResetWorkspace(() => {
      stopActiveVoice();
      requestAnimationFrame(() => {
        textareaRef.current?.focus();
      });
    });
  };

  const handleImageFile = (file: File) => {
    if (!ALLOWED_IMAGE_MIME_TYPES.includes(file.type as SupportedImageMimeType)) {
      setValidationError("Unsupported image format. Please upload PNG, JPEG, or WEBP.");
      return;
    }
    if (file.size > MAX_IMAGE_SIZE_BYTES) {
      setValidationError("Image exceeds 4MB limit. Please choose a smaller image.");
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      const result = typeof reader.result === "string" ? reader.result : "";
      const base64 = result.includes(",") ? result.split(",")[1] : result;
      if (!base64) {
        setValidationError("Failed to read image file.");
        return;
      }
      onImageChange(base64, file.type as SupportedImageMimeType);
      setValidationError(null);
    };
    reader.onerror = () => {
      setValidationError("Failed to read image file.");
    };
    reader.readAsDataURL(file);
  };

  const handleFileInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      handleImageFile(file);
    }
    e.target.value = "";
  };

  const handleDragOver = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    if (!isLoading && aiEnabled) setIsDragging(true);
  };

  const handleDragLeave = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(false);
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(false);
    if (isLoading || isImageUploadDisabled) return;
    const file = e.dataTransfer.files?.[0];
    if (file) {
      onConfirmResultReset(() => handleImageFile(file));
    }
  };

  const handlePaste = (e: React.ClipboardEvent<HTMLTextAreaElement>) => {
    if (isImageUploadDisabled) return;
    const items = e.clipboardData?.items;
    if (!items) return;
    for (const item of Array.from(items)) {
      if (item.type.startsWith("image/")) {
        const file = item.getAsFile();
        if (file) {
          e.preventDefault();
          onConfirmResultReset(() => handleImageFile(file));
          break;
        }
      }
    }
  };

  const startVoiceRecording = () => {
    try {
      const recognition = new SpeechRecognitionAPI();
      recognition.continuous = true;
      recognition.interimResults = false;
      recognition.lang = navigator.language || "en-US";

      recognition.onresult = (event: any) => {
        let newTranscript = "";
        for (let i = event.resultIndex; i < event.results.length; i++) {
          if (event.results[i].isFinal) {
            newTranscript += event.results[i][0].transcript + " ";
          }
        }
        const cleaned = newTranscript.trim();
        if (cleaned) {
          setNotes(prev => (prev.trim() ? `${prev.trim()} ${cleaned}` : cleaned));
          setValidationError(null);
        }
      };

      recognition.onerror = (event: any) => {
        recognitionRef.current = null;
        setIsListening(false);
        const code = event?.error;
        if (code === "not-allowed" || code === "service-not-allowed") {
          setValidationError("Microphone access was blocked by the browser. Please allow microphone permissions.");
        } else if (code === "network") {
          setValidationError("Voice recognition network error. Check your connection or type notes manually.");
        } else if (code && code !== "aborted") {
          setValidationError(`Voice recognition error (${code}). Please try again.`);
        }
      };

      recognition.onend = () => {
        recognitionRef.current = null;
        setIsListening(false);
      };

      recognitionRef.current = recognition;
      onVoiceStart();
      setValidationError(null);
      recognition.start();
      setIsListening(true);
    } catch {
      recognitionRef.current = null;
      setIsListening(false);
      setValidationError("Failed to start voice recognition.");
    }
  };

  const handleToggleVoice = () => {
    if (!SpeechRecognitionAPI || (isLoading && !isListening)) return;

    if (isListening) {
      setIsListening(false);
      const activeRecognition = recognitionRef.current;
      recognitionRef.current = null;
      if (activeRecognition) {
        try {
          activeRecognition.stop();
        } catch {
          try {
            activeRecognition.abort();
          } catch {
            // Ignore cleanup errors
          }
        }
      }
      return;
    }

    onConfirmResultReset(startVoiceRecording);
  };

  const handleChange = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
    setNotes(e.target.value);
    if (validationError) setValidationError(null);
  };

  const getPresetIcon = (id: string) => {
    switch (id) {
      case "client-sales":
        return <Briefcase className="w-3.5 h-3.5 text-cyan-400" />;
      case "personal-ops":
        return <Receipt className="w-3.5 h-3.5 text-emerald-400" />;
      case "brain-dump":
        return <Mic className="w-3.5 h-3.5 text-amber-400" />;
      case "engineering-sync":
      default:
        return <Terminal className="w-3.5 h-3.5 text-emerald-400" />;
    }
  };

  const activePreset = SAMPLE_PRESETS.find(p => p.id === selectedPresetId) || SAMPLE_PRESETS[0];

  return (
    <div className="bg-zinc-900/60 border border-zinc-800/80 rounded-xl p-5 shadow-xl backdrop-blur-sm">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center space-x-2 min-w-0">
            <FileText className="w-4 h-4 text-emerald-400 flex-shrink-0" />
            <h2 className="text-sm font-semibold text-zinc-200 truncate">Input Notes or Brain Dump</h2>
            <span className="text-xs font-mono text-zinc-500 whitespace-nowrap">
              ({wordCount} {wordCount === 1 ? "word" : "words"})
            </span>
          </div>

          {hasWorkspaceData && (
            <button
              type="button"
              onClick={handleClear}
              disabled={isLoading}
              className="sm:hidden inline-flex items-center space-x-1 text-xs text-zinc-400 hover:text-rose-300 px-2 py-1 rounded-md hover:bg-rose-500/10 border border-transparent hover:border-rose-500/25 transition-colors cursor-pointer whitespace-nowrap flex-shrink-0"
              title="Reset entire workspace (notes, image, results, and conflict state)"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Clear All</span>
            </button>
          )}
        </div>

        <div className="flex items-center gap-2 relative w-full sm:w-auto" ref={dropdownRef}>
          {hasWorkspaceData && (
            <button
              type="button"
              onClick={handleClear}
              disabled={isLoading}
              className="hidden sm:inline-flex items-center space-x-1 text-xs text-zinc-400 hover:text-rose-300 px-2.5 py-1.5 rounded-md hover:bg-rose-500/10 border border-transparent hover:border-rose-500/25 transition-colors cursor-pointer whitespace-nowrap"
              title="Reset entire workspace (notes, image, results, and conflict state)"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Clear All</span>
            </button>
          )}

          <div className="grid grid-cols-2 gap-2 w-full sm:flex sm:items-center sm:w-auto">
            <button
              type="button"
              onClick={onTryDemo}
              disabled={isLoading}
              className="flex items-center justify-center space-x-1.5 text-xs font-semibold text-cyan-300 hover:text-cyan-200 bg-cyan-500/15 hover:bg-cyan-500/25 border border-cyan-500/35 px-3 py-2 sm:py-1.5 min-h-[40px] sm:min-h-0 rounded-lg transition-all cursor-pointer shadow-sm active:scale-[0.99] whitespace-nowrap"
              title="Instant 0ms interactive demo with PII masking & schedule conflict"
            >
              <Zap className="w-3.5 h-3.5 text-cyan-400 flex-shrink-0" />
              <span>Try Live Demo</span>
            </button>

            {/* Scenario Selector Dropdown Trigger */}
            <div className="relative">
              <button
                type="button"
                onClick={() => setDropdownOpen(prev => !prev)}
                disabled={isLoading}
                className="w-full sm:w-auto flex items-center justify-center space-x-1.5 text-xs font-medium text-emerald-400 hover:text-emerald-300 bg-emerald-500/10 hover:bg-emerald-500/15 border border-emerald-500/25 px-3 py-2 sm:py-1.5 min-h-[40px] sm:min-h-0 rounded-lg transition-all cursor-pointer shadow-sm active:scale-[0.99] whitespace-nowrap"
                title="Select sample scenario"
              >
                <Sparkles className="w-3.5 h-3.5 text-emerald-400 flex-shrink-0" />
                <span>
                  <span className="hidden sm:inline">Sample: </span>
                  <strong className="font-semibold text-emerald-300">{activePreset.label.split(" ")[0]}</strong>
                </span>
                <ChevronDown className={`w-3 h-3 text-emerald-400 flex-shrink-0 transition-transform duration-200 ${dropdownOpen ? "rotate-180" : ""}`} />
              </button>

            {/* Dropdown Menu */}
            {dropdownOpen && (
              <div className="absolute right-0 mt-2 w-72 sm:w-80 bg-zinc-950 border border-zinc-800 rounded-xl shadow-2xl p-1.5 z-50 animate-fadeIn backdrop-blur-xl">
                <div className="px-2.5 py-1.5 text-[11px] font-mono text-zinc-500 border-b border-zinc-900 mb-1">
                  Select Test Scenario
                </div>

                <div className="space-y-1">
                  {SAMPLE_PRESETS.map((preset) => {
                    const isSelected = preset.id === selectedPresetId;

                    return (
                      <button
                        key={preset.id}
                        type="button"
                        onClick={() => handleSelectPreset(preset)}
                        className={`w-full text-left p-2.5 rounded-lg transition-all flex items-start justify-between gap-2.5 cursor-pointer ${
                          isSelected
                            ? "bg-zinc-900 text-zinc-100 border border-emerald-500/30"
                            : "hover:bg-zinc-900/70 text-zinc-300 border border-transparent"
                        }`}
                      >
                        <div className="flex items-start space-x-2.5">
                          <div className="mt-0.5 p-1 rounded bg-zinc-900 border border-zinc-800">
                            {getPresetIcon(preset.id)}
                          </div>
                          <div>
                            <div className="flex items-center space-x-1.5">
                              <span className="text-xs font-medium text-zinc-100">
                                {preset.label}
                              </span>
                              {preset.id === "engineering-sync" && (
                                <span className="text-[9px] font-mono px-1.5 py-0.2 rounded bg-zinc-800 text-zinc-400">
                                  Default
                                </span>
                              )}
                            </div>
                            <p className="text-[11px] text-zinc-400 leading-tight mt-0.5">
                              {preset.description}
                            </p>
                          </div>
                        </div>

                        {isSelected && (
                          <Check className="w-4 h-4 text-emerald-400 flex-shrink-0 mt-0.5" />
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
            </div>
          </div>
        </div>
      </div>

      <div
        className={`relative rounded-lg transition-all ${
          isDragging ? "ring-2 ring-emerald-500/60 bg-emerald-500/5" : ""
        }`}
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
        onDrop={handleDrop}
      >
        <textarea
          ref={textareaRef}
          value={notes}
          onChange={handleChange}
          onPaste={handlePaste}
          disabled={isLoading}
          rows={6}
          placeholder="Paste messy meeting fragments, voice notes, chat threads, or drop/paste a whiteboard screenshot (PNG/JPEG/WEBP, max 4MB)..."
          className="w-full bg-zinc-950/80 border border-zinc-800 focus:border-emerald-500/60 focus:ring-1 focus:ring-emerald-500/30 rounded-lg p-3.5 text-base sm:text-sm text-zinc-100 placeholder-zinc-500 font-sans resize-y focus:outline-none transition-all leading-relaxed"
        />

        {isDragging && (
          <div className="pointer-events-none absolute inset-0 rounded-lg border-2 border-dashed border-emerald-400/70 bg-zinc-950/70 flex items-center justify-center text-xs font-medium text-emerald-300">
            Drop whiteboard photo or screenshot here
          </div>
        )}
      </div>

      {/* Image Thumbnail Preview */}
      {imageBase64 && imageMimeType && (
        <div className="mt-3 flex items-center justify-between bg-zinc-950/80 border border-zinc-800 rounded-lg p-2.5 animate-fadeIn">
          <div className="flex items-center space-x-3">
            <img
              src={`data:${imageMimeType};base64,${imageBase64}`}
              alt="Attached visual capture"
              className="w-12 h-12 object-cover rounded-md border border-zinc-700"
            />
            <div>
              <p className="text-xs font-medium text-zinc-200">Visual Capture Attached</p>
              <p className="text-[11px] font-mono text-zinc-400">{imageMimeType}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => onImageChange(null, null)}
            disabled={isLoading}
            title="Remove image"
            className="p-1.5 rounded-md text-zinc-400 hover:text-rose-400 hover:bg-zinc-900 transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {validationError && (
        <div className="mt-3 flex items-center space-x-2 text-rose-400 bg-rose-500/10 border border-rose-500/20 rounded-lg p-2.5 text-xs animate-fadeIn">
          <AlertCircle className="w-4 h-4 flex-shrink-0" />
          <span>{validationError}</span>
        </div>
      )}

      <div className="mt-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-2 border-t border-zinc-800/60">
        <div className="grid grid-cols-2 gap-2 w-full sm:flex sm:items-center sm:w-auto">
          <input
            ref={fileInputRef}
            type="file"
            accept="image/png,image/jpeg,image/webp"
            onChange={handleFileInputChange}
            className="hidden"
          />
          <button
            type="button"
            onClick={() => onConfirmResultReset(() => fileInputRef.current?.click())}
            disabled={isLoading || isImageUploadDisabled}
            className={`flex items-center justify-center space-x-1.5 text-xs font-medium px-3 py-2 sm:py-1.5 min-h-[40px] sm:min-h-0 rounded-lg border transition-colors ${
              isImageUploadDisabled
                ? "bg-zinc-900/60 text-zinc-500 border-zinc-800 opacity-50 cursor-not-allowed"
                : "text-zinc-300 hover:text-zinc-100 bg-zinc-800/70 hover:bg-zinc-800 border-zinc-700/80 cursor-pointer disabled:opacity-50"
            }`}
            title={
              isImageUploadDisabled
                ? "Image extraction requires AI Mode (online)"
                : "Upload whiteboard photo or chat screenshot (PNG, JPEG, WEBP, max 4MB)"
            }
          >
            <ImagePlus className={`w-3.5 h-3.5 ${isImageUploadDisabled ? "text-zinc-500" : "text-cyan-400"}`} />
            <span>Attach Image</span>
          </button>

          <button
            type="button"
            onClick={handleToggleVoice}
            disabled={!isSpeechSupported || (isLoading && !isListening)}
            title={
              !isSpeechSupported
                ? "Voice input is not supported in this browser"
                : isListening
                ? "Stop voice recording"
                : "Start voice brain dump"
            }
            className={`flex items-center justify-center space-x-1.5 text-xs font-medium px-3 py-2 sm:py-1.5 min-h-[40px] sm:min-h-0 rounded-lg border transition-all ${
              !isSpeechSupported
                ? "bg-zinc-900/60 text-zinc-500 border-zinc-800 cursor-not-allowed opacity-60"
                : isListening
                ? "bg-rose-500/20 text-rose-300 border-rose-500/50 animate-pulse cursor-pointer"
                : "bg-zinc-800/70 hover:bg-zinc-800 text-zinc-300 hover:text-zinc-100 border-zinc-700/80 cursor-pointer"
            }`}
          >
            {!isSpeechSupported ? (
              <MicOff className="w-3.5 h-3.5 text-zinc-500" />
            ) : isListening ? (
              <Square className="w-3 h-3 text-rose-400 fill-rose-400" />
            ) : (
              <Mic className="w-3.5 h-3.5 text-amber-400" />
            )}
            <span>{isListening ? "Stop Listening" : "Voice Memo"}</span>
          </button>
        </div>

        <button
          type="button"
          onClick={onProcess}
          disabled={isLoading || isDemoUnmodified || (!notes.trim() && !imageBase64)}
          title={
            isDemoUnmodified
              ? "Edit the notes above or click Clear All to run live processing."
              : undefined
          }
          className={`flex items-center justify-center space-x-2 px-5 py-2.5 rounded-lg text-sm font-medium transition-all shadow-lg ${
            isLoading || isDemoUnmodified || (!notes.trim() && !imageBase64)
              ? "bg-zinc-800 text-zinc-400 cursor-not-allowed border border-zinc-700"
              : "bg-emerald-600 hover:bg-emerald-500 text-white shadow-emerald-600/20 hover:shadow-emerald-500/30 cursor-pointer active:scale-[0.99]"
          }`}
        >
          {isLoading ? (
            <>
              <div className="w-4 h-4 border-2 border-zinc-400 border-t-transparent rounded-full animate-spin" />
              <span>Analyzing & extracting...</span>
            </>
          ) : isDemoUnmodified ? (
            <>
              <span>Demo Loaded ✓</span>
            </>
          ) : (
            <>
              <span>Process Notes</span>
              <ArrowRight className="w-4 h-4" />
            </>
          )}
        </button>
      </div>
    </div>
  );
};
