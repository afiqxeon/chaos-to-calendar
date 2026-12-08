import React, { useEffect, useMemo, useState } from "react";
import { Header } from "./components/Header";
import { NoteInputArea } from "./components/NoteInputArea";
import { ActionItemsList } from "./components/ActionItemsList";
import { CalendarEventsList } from "./components/CalendarEventsList";
import { AiSettingsModal } from "./components/AiSettingsModal";
import { ArchitectureModal } from "./components/ArchitectureModal";
import { HistoryModal } from "./components/HistoryModal";
import { ConfirmModal, ConfirmModalVariant } from "./components/ConfirmModal";
import { AiSettings, clearAiSettings, clearIcalUrl, loadAiSettings, loadIcalUrl, saveAiSettings, saveIcalUrl } from "./lib/aiSettings";
import { buildInteractiveDemoScenario, DEMO_NOTES } from "./lib/demoScenario";
import { clearHistory, deleteHistoryEntry, HistoryEntry, loadHistory, saveHistoryEntry, updateHistoryEntry, updateHistoryResult } from "./lib/history";
import { SAMPLE_PRESETS } from "./utils/samples";
import { ActionTask, CalendarEvent, ExportAction } from "./types";
import { scrubPii, restorePii } from "./utils/privacy";
import { ParsedEvent, parseExistingIcs, detectAllConflicts, findNextFreeSlot, findTimeboxSlot } from "./utils/conflict";
import { formatDueAtBadge } from "./utils/extraction";
import { AlertCircle, AlertTriangle, CheckCircle2, RefreshCw, Sparkles } from "lucide-react";

type FallbackReason = "OVERLOADED" | "RATE_LIMIT" | "TIMEOUT" | "AUTH_ERROR" | "ERROR";

export const App: React.FC = () => {
  const [notes, setNotes] = useState<string>("");
  const [tasks, setTasks] = useState<ActionTask[]>([]);
  const [events, setEvents] = useState<CalendarEvent[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [validationError, setValidationError] = useState<string | null>(null);
  const [serverError, setServerError] = useState<string | null>(null);
  const [hasProcessed, setHasProcessed] = useState<boolean>(false);
  const [source, setSource] = useState<"llm" | "parser" | null>(null);
  const [provider, setProvider] = useState<"gemini" | "openai" | "anthropic" | null>(null);
  const [serverAiEnabled, setServerAiEnabled] = useState<boolean>(false);
  const [appMode, setAppMode] = useState<"demo" | "production">("production");
  const [byokSettings, setByokSettings] = useState<AiSettings | null>(() => loadAiSettings());
  const [isSettingsOpen, setIsSettingsOpen] = useState<boolean>(false);
  const [isArchitectureModalOpen, setIsArchitectureModalOpen] = useState<boolean>(false);
  const [isHistoryOpen, setIsHistoryOpen] = useState<boolean>(false);
  const [historyEntries, setHistoryEntries] = useState<HistoryEntry[]>(() => loadHistory());
  const [confirmDialog, setConfirmDialog] = useState<{
    title: string;
    message: string;
    confirmLabel: string;
    variant: ConfirmModalVariant;
    onConfirm: () => void;
  } | null>(null);
  const aiEnabled = Boolean(byokSettings?.apiKey?.trim()) || serverAiEnabled;
  const [fallbackReason, setFallbackReason] = useState<FallbackReason | null>(null);
  const [serverErrorRetryable, setServerErrorRetryable] = useState<boolean>(true);
  const [imageBase64, setImageBase64] = useState<string | null>(null);
  const [imageMimeType, setImageMimeType] = useState<"image/png" | "image/jpeg" | "image/webp" | null>(null);
  const [piiMaskedCount, setPiiMaskedCount] = useState<number>(0);
  const [existingEvents, setExistingEvents] = useState<ParsedEvent[]>([]);
  const [icalUrl, setIcalUrl] = useState<string>(() => loadIcalUrl());
  const [isSyncingIcal, setIsSyncingIcal] = useState<boolean>(false);
  const [icalSyncWarning, setIcalSyncWarning] = useState<string | null>(null);
  const [activeHistoryId, setActiveHistoryId] = useState<string | null>(null);
  const [resolvedEventIds, setResolvedEventIds] = useState<Set<string>>(() => new Set());
  const [isInteractiveDemo, setIsInteractiveDemo] = useState<boolean>(false);
  const isDemoUnmodified = isInteractiveDemo && notes === DEMO_NOTES && !imageBase64;
  const hasResults =
    hasProcessed || tasks.length > 0 || events.length > 0 || existingEvents.length > 0;
  const hasWorkspaceData = Boolean(notes.trim() || imageBase64 || hasResults);
  const isUnmodifiedSample = SAMPLE_PRESETS.some(preset => preset.content === notes);
  const hasCustomOrProcessedWork = Boolean(
    hasResults || imageBase64 || (notes.trim() && !isUnmodifiedSample)
  );

  useEffect(() => {
    let active = true;
    const checkHealth = async () => {
      try {
        let res = await fetch("/api/health");
        if (!res.ok) {
          res = await fetch("http://127.0.0.1:3001/api/health");
        }
        if (res.ok && active) {
          const data = await res.json();
          setAppMode(data.appMode === "demo" ? "demo" : "production");
          setServerAiEnabled(Boolean(data.aiEnabled));
        }
      } catch {
        try {
          const res = await fetch("http://127.0.0.1:3001/api/health");
          if (res.ok && active) {
            const data = await res.json();
            setAppMode(data.appMode === "demo" ? "demo" : "production");
            setServerAiEnabled(Boolean(data.aiEnabled));
          }
        } catch {
          if (active) setServerAiEnabled(false);
        }
      }
    };
    checkHealth();
    return () => {
      active = false;
    };
  }, []);

  const { conflicts, competingEventsById, totalConflicts, syncedExternalEventIds } = useMemo(
    () =>
      detectAllConflicts(events, {
        historyEntries: historyEntries.map(h => ({ id: h.id, events: h.result.events })),
        activeHistoryId,
        externalEvents: existingEvents
      }),
    [events, historyEntries, activeHistoryId, existingEvents]
  );

  const syncExternalIcalEvents = async (targetUrl: string) => {
    const trimmed = targetUrl.trim();
    if (!trimmed) {
      setExistingEvents([]);
      setIcalSyncWarning(null);
      return;
    }

    setIsSyncingIcal(true);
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

      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        throw new Error(errData.error || `HTTP ${res.status}`);
      }

      const data = await res.json();
      const parsed = parseExistingIcs(typeof data.icsText === "string" ? data.icsText : "").map(
        evt => ({ ...evt, source: "external" as const })
      );
      setExistingEvents(parsed);
      setIcalSyncWarning(null);
    } catch {
      setIcalSyncWarning(
        "External iCal sync failed (offline or unreachable). Showing Internal & Local History conflicts."
      );
    } finally {
      setIsSyncingIcal(false);
    }
  };

  const handleMoveToNextFreeSlot = (eventId: string) => {
    const target = events.find(evt => evt.id === eventId);
    if (!target) return;
    const competing = competingEventsById[eventId] || existingEvents;
    const nextSlot = findNextFreeSlot(target, competing);
    if (!nextSlot) return;

    const nextEvents = events.map(evt =>
      evt.id === eventId
        ? {
            ...evt,
            startIso: nextSlot.startIso,
            endIso: nextSlot.endIso,
            isAllDay: false,
            addedToCalendar: false,
            lastExportAction: undefined
          }
        : evt
    );

    setEvents(nextEvents);
    if (activeHistoryId) {
      setHistoryEntries(updateHistoryResult(activeHistoryId, { tasks, events: nextEvents }));
    }
    setResolvedEventIds(prev => {
      const next = new Set(prev);
      next.add(eventId);
      return next;
    });
  };

  const clearProcessingResults = () => {
    setTasks([]);
    setEvents([]);
    setExistingEvents([]);
    setIcalSyncWarning(null);
    setActiveHistoryId(null);
    setResolvedEventIds(new Set());
    setPiiMaskedCount(0);
    setHasProcessed(false);
    setIsInteractiveDemo(false);
    setSource(null);
    setProvider(null);
    setValidationError(null);
    setServerError(null);
    setServerErrorRetryable(true);
    setFallbackReason(null);
    setIsLoading(false);
  };

  const handleSelectSample = (sampleText: string, onConfirmed?: () => void) => {
    const execute = () => {
      onConfirmed?.();
      setImageBase64(null);
      setImageMimeType(null);
      clearProcessingResults();
      setNotes(sampleText);
    };

    if (!hasCustomOrProcessedWork) {
      execute();
      return;
    }

    setConfirmDialog({
      title: "Replace current workspace?",
      message: "Loading this sample will overwrite your current notes and clear existing results.",
      confirmLabel: "Replace",
      variant: "warning",
      onConfirm: execute
    });
  };

  const confirmBeforeResultReset = (action: () => void) => {
    if (!hasResults) {
      action();
      return;
    }

    setConfirmDialog({
      title: "Clear previous results?",
      message: "Starting a new image or voice input will reset your current extracted tasks and events.",
      confirmLabel: "Continue",
      variant: "primary",
      onConfirm: action
    });
  };

  const handleImageChange = (
    b64: string | null,
    mime: "image/png" | "image/jpeg" | "image/webp" | null
  ) => {
    if (b64) {
      if (isInteractiveDemo && notes === DEMO_NOTES) {
        setNotes("");
      }
      clearProcessingResults();
    }
    setImageBase64(b64);
    setImageMimeType(mime);
  };

  const handleVoiceStart = () => {
    if (isInteractiveDemo && notes === DEMO_NOTES) {
      setNotes("");
    }
    clearProcessingResults();
  };

  const syncResultToHistory = (nextTasks: ActionTask[], nextEvents: CalendarEvent[]) => {
    if (activeHistoryId) {
      setHistoryEntries(
        updateHistoryEntry(activeHistoryId, {
          result: { tasks: nextTasks, events: nextEvents }
        })
      );
    }
  };

  const handleToggleTask = (id: string) => {
    const nextTasks = tasks.map(task =>
      task.id === id ? { ...task, completed: !task.completed } : task
    );
    setTasks(nextTasks);
    syncResultToHistory(nextTasks, events);
  };

  const handleUpdateTask = (
    id: string,
    updates: Partial<Pick<ActionTask, "title" | "priority" | "reasoning">>
  ) => {
    const nextTasks = tasks.map(task => (task.id === id ? { ...task, ...updates } : task));
    setTasks(nextTasks);
    syncResultToHistory(nextTasks, events);
  };

  const handleDeleteTask = (id: string) => {
    const nextTasks = tasks.filter(task => task.id !== id);
    setTasks(nextTasks);
    syncResultToHistory(nextTasks, events);
  };

  const handleAddTask = (title: string, reasoning?: string) => {
    const newTask: ActionTask = {
      id: `task-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      title,
      priority: "Medium",
      ...(reasoning ? { reasoning } : {})
    };
    const nextTasks = [...tasks, newTask];
    setTasks(nextTasks);
    syncResultToHistory(nextTasks, events);
  };

  const handleTimeboxTask = (taskId: string) => {
    const task = tasks.find(t => t.id === taskId);
    if (!task) return;

    if (task.scheduledEventId && events.some(e => e.id === task.scheduledEventId)) {
      return;
    }

    const currentAsParsed: ParsedEvent[] = events
      .map(evt => ({
        summary: evt.title,
        start: new Date(evt.startIso),
        end: new Date(evt.endIso),
        source: "internal" as const
      }))
      .filter(evt => !isNaN(evt.start.getTime()) && !isNaN(evt.end.getTime()));

    const historyAsParsed: ParsedEvent[] = historyEntries
      .filter(h => !activeHistoryId || h.id !== activeHistoryId)
      .flatMap(h =>
        h.result.events.map(evt => ({
          summary: evt.title,
          start: new Date(evt.startIso),
          end: new Date(evt.endIso),
          source: "history" as const
        }))
      )
      .filter(evt => !isNaN(evt.start.getTime()) && !isNaN(evt.end.getTime()));

    const competing = [...currentAsParsed, ...historyAsParsed, ...existingEvents];
    const slot = findTimeboxSlot(competing, new Date(), 30, task.dueAt);
    if (!slot) return;

    const dueLabel = formatDueAtBadge(task.dueAt);
    const newEvent: CalendarEvent = {
      id: `focus-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      title: `[Focus] ${task.title}`,
      startIso: slot.startIso,
      endIso: slot.endIso,
      isAllDay: false,
      durationMinutes: 30,
      description: dueLabel
        ? `Focus block · Due ${dueLabel}${task.reasoning ? `\n${task.reasoning}` : ""}`
        : task.reasoning || `Focus block for: ${task.title}`,
      type: "event"
    };

    const nextEvents = [...events, newEvent];
    const nextTasks = tasks.map(t =>
      t.id === taskId ? { ...t, scheduledEventId: newEvent.id } : t
    );

    setEvents(nextEvents);
    setTasks(nextTasks);
    syncResultToHistory(nextTasks, nextEvents);
  };

  const handleUpdateEvent = (
    eventId: string,
    updates: { title: string; startIso: string; endIso: string; durationMinutes: number }
  ) => {
    const nextEvents = events.map(evt =>
      evt.id === eventId
        ? { ...evt, ...updates, addedToCalendar: false, lastExportAction: undefined }
        : evt
    );
    setEvents(nextEvents);
    if (activeHistoryId) {
      setHistoryEntries(updateHistoryResult(activeHistoryId, { tasks, events: nextEvents }));
    }
  };

  const handleSetEventExportAction = (eventId: string, action: ExportAction | undefined) => {
    const nextEvents = events.map(evt =>
      evt.id === eventId
        ? {
            ...evt,
            lastExportAction: action,
            ...(action === undefined ? { addedToCalendar: false } : {})
          }
        : evt
    );
    setEvents(nextEvents);
    if (activeHistoryId) {
      setHistoryEntries(
        updateHistoryEntry(activeHistoryId, { result: { tasks, events: nextEvents } })
      );
    }
  };

  const handleMarkAllExportedIcs = () => {
    const nextEvents = events.map(evt => ({ ...evt, lastExportAction: "ics" as const }));
    setEvents(nextEvents);
    if (activeHistoryId) {
      setHistoryEntries(
        updateHistoryEntry(activeHistoryId, { result: { tasks, events: nextEvents } })
      );
    }
  };

  const executeTryDemo = () => {
    const demo = buildInteractiveDemoScenario();
    setNotes(demo.notes);
    setImageBase64(null);
    setImageMimeType(null);
    setTasks(demo.tasks);
    setEvents(demo.events);
    setExistingEvents(demo.existingEvents);
    setResolvedEventIds(new Set());
    setActiveHistoryId(null);
    setPiiMaskedCount(demo.piiMaskedCount);
    setValidationError(null);
    setServerError(null);
    setFallbackReason(null);
    setSource(null);
    setProvider(null);
    setIsInteractiveDemo(true);
    setHasProcessed(true);
  };

  const handleTryDemo = () => {
    if (!hasCustomOrProcessedWork) {
      executeTryDemo();
      return;
    }

    setConfirmDialog({
      title: "Replace current workspace?",
      message: "Loading the live demo will overwrite your current notes and clear existing results.",
      confirmLabel: "Replace",
      variant: "warning",
      onConfirm: executeTryDemo
    });
  };

  const handleResetWorkspace = (onConfirmed?: () => void) => {
    const execute = () => {
      onConfirmed?.();
      setNotes("");
      setImageBase64(null);
      setImageMimeType(null);
      clearProcessingResults();
    };

    if (!hasWorkspaceData) {
      execute();
      return;
    }

    setConfirmDialog({
      title: "Clear workspace?",
      message: "This will erase your current notes, attached image, and generated tasks and events.",
      confirmLabel: "Clear All",
      variant: "danger",
      onConfirm: execute
    });
  };

  const processNotes = async (isRetry = false) => {
    const trimmed = notes.trim();
    const words = trimmed ? trimmed.split(/\s+/).length : 0;

    if (words < 5 && !imageBase64) {
      setValidationError("Please paste some meeting notes (minimum 5 words) or attach an image.");
      return;
    }

    setValidationError(null);
    setServerError(null);
    setServerErrorRetryable(true);
    setFallbackReason(null);
    setIsInteractiveDemo(false);
    setResolvedEventIds(new Set());
    setIsLoading(true);

    try {
      const anchorTimestamp = new Date().toISOString();
      const timezone = Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
      const { scrubbedText, map: piiMap, count: maskedCount } = scrubPii(trimmed);

      const payload = JSON.stringify({
        notes: scrubbedText,
        ...(imageBase64 && imageMimeType ? { imageBase64, imageMimeType } : {}),
        anchorTimestamp,
        timezone
      });

      const headers: Record<string, string> = {
        "Content-Type": "application/json"
      };
      if (byokSettings?.apiKey?.trim()) {
        headers["x-llm-provider"] = byokSettings.provider;
        headers["x-llm-api-key"] = byokSettings.apiKey.trim();
        if (byokSettings.model?.trim()) {
          headers["x-llm-model"] = byokSettings.model.trim();
        }
      }

      let res: Response;
      try {
        res = await fetch("/api/process", {
          method: "POST",
          headers,
          body: payload
        });
        if (!res.ok && res.status >= 500) {
          res = await fetch("http://127.0.0.1:3001/api/process", {
            method: "POST",
            headers,
            body: payload
          });
        }
      } catch (proxyErr) {
        res = await fetch("http://127.0.0.1:3001/api/process", {
          method: "POST",
          headers,
          body: payload
        });
      }

      if (!res.ok) {
        const errorData = await res.json().catch(() => ({}));
        setServerErrorRetryable(typeof errorData.retryable === "boolean" ? errorData.retryable : true);
        throw new Error(errorData.error || `HTTP error ${res.status}`);
      }

      const data = await res.json();
      const restoredTasks = restorePii<ActionTask[]>(data.tasks || [], piiMap);
      const restoredEvents = restorePii<CalendarEvent[]>(data.events || [], piiMap);
      setTasks(restoredTasks);
      setEvents(restoredEvents);
      setPiiMaskedCount(maskedCount);
      setSource(data.source || null);
      setProvider(data.provider || null);
      setFallbackReason(data.fallbackReason || null);
      setHasProcessed(true);

      const normalizedNotes = trimmed || "[Image Note]";
      const nextResult = { tasks: restoredTasks, events: restoredEvents };
      const nextMode: "ai" | "offline" = data.source === "llm" ? "ai" : "offline";
      const activeEntry = activeHistoryId
        ? historyEntries.find(entry => entry.id === activeHistoryId)
        : undefined;
      const shouldUpdateActive = Boolean(
        activeHistoryId && (isRetry || activeEntry?.notes === normalizedNotes)
      );

      if (shouldUpdateActive && activeHistoryId) {
        const updatedHistory = updateHistoryEntry(
          activeHistoryId,
          {
            result: nextResult,
            mode: nextMode,
            provider: data.provider || null,
            piiCount: maskedCount
          },
          true
        );
        setHistoryEntries(updatedHistory);
      } else {
        const updatedHistory = saveHistoryEntry({
          notes: normalizedNotes,
          result: nextResult,
          mode: nextMode,
          provider: data.provider || null,
          piiCount: maskedCount
        });
        setHistoryEntries(updatedHistory);
        setActiveHistoryId(updatedHistory[0]?.id ?? null);
      }

      if (icalUrl.trim()) {
        void syncExternalIcalEvents(icalUrl);
      } else {
        setExistingEvents([]);
        setIcalSyncWarning(null);
      }
    } catch (err: any) {
      console.error("Processing failed:", err);
      setServerError(err.message || "Failed to process notes. Make sure the local server is running on port 3001.");
    } finally {
      setIsLoading(false);
    }
  };

  const applyHistoryEntry = (entry: HistoryEntry) => {
    setImageBase64(null);
    setImageMimeType(null);
    clearProcessingResults();
    setNotes(entry.notes);
    setTasks(entry.result.tasks);
    setEvents(entry.result.events);
    setPiiMaskedCount(entry.piiCount);
    setSource(entry.mode === "ai" ? "llm" : "parser");
    setProvider(entry.provider ?? null);
    setActiveHistoryId(entry.id);
    setHasProcessed(true);
    setIsHistoryOpen(false);
    if (icalUrl.trim()) {
      void syncExternalIcalEvents(icalUrl);
    }
  };

  const handleSelectHistoryEntry = (entry: HistoryEntry) => {
    if (!hasCustomOrProcessedWork) {
      applyHistoryEntry(entry);
      return;
    }

    setConfirmDialog({
      title: "Load from history?",
      message: "Loading this history item will overwrite your current notes and clear existing results.",
      confirmLabel: "Load",
      variant: "warning",
      onConfirm: () => applyHistoryEntry(entry)
    });
  };

  const handleDeleteHistoryEntry = (id: string) => {
    setHistoryEntries(deleteHistoryEntry(id));
  };

  const handleClearHistory = () => {
    setHistoryEntries(clearHistory());
  };

  return (
    <div className="min-h-screen bg-zinc-950 text-zinc-100 flex flex-col font-sans">
      <Header
        aiEnabled={aiEnabled}
        historyCount={historyEntries.length}
        onOpenAiSettings={() => setIsSettingsOpen(true)}
        onOpenArchitecture={() => setIsArchitectureModalOpen(true)}
        onOpenHistory={() => setIsHistoryOpen(true)}
      />

      <ArchitectureModal
        isOpen={isArchitectureModalOpen}
        onClose={() => setIsArchitectureModalOpen(false)}
        onStartDemo={handleTryDemo}
      />

      <HistoryModal
        isOpen={isHistoryOpen}
        entries={historyEntries}
        onClose={() => setIsHistoryOpen(false)}
        onSelectEntry={handleSelectHistoryEntry}
        onDeleteEntry={handleDeleteHistoryEntry}
        onClearHistory={handleClearHistory}
      />

      <ConfirmModal
        isOpen={Boolean(confirmDialog)}
        title={confirmDialog?.title || ""}
        message={confirmDialog?.message || ""}
        confirmLabel={confirmDialog?.confirmLabel || "Confirm"}
        variant={confirmDialog?.variant || "primary"}
        onConfirm={() => {
          const action = confirmDialog?.onConfirm;
          setConfirmDialog(null);
          action?.();
        }}
        onCancel={() => setConfirmDialog(null)}
      />

      <AiSettingsModal
        isOpen={isSettingsOpen}
        onClose={() => setIsSettingsOpen(false)}
        appMode={appMode}
        initialSettings={byokSettings}
        initialIcalUrl={icalUrl}
        onSave={settings => {
          const saved = saveAiSettings(settings);
          setByokSettings(saved);
        }}
        onClear={() => {
          clearAiSettings();
          setByokSettings(null);
        }}
        onSaveIcalUrl={url => {
          const saved = saveIcalUrl(url);
          setIcalUrl(saved);
          if (saved) {
            void syncExternalIcalEvents(saved);
          }
        }}
        onClearIcalUrl={() => {
          clearIcalUrl();
          setIcalUrl("");
          setExistingEvents([]);
          setIcalSyncWarning(null);
        }}
      />

      <main className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 pt-4 pb-5 sm:py-8 space-y-5 sm:space-y-6">
        {/* Intro Banner */}
        <div className="text-center max-w-2xl mx-auto space-y-1.5 pb-1 sm:pb-2">
          <h1 className="text-2xl sm:text-4xl font-bold tracking-tight text-white leading-tight">
            Turn meeting chaos into calendar clarity
          </h1>
          <p className="text-xs sm:text-sm text-zinc-400">
            Paste unstructured notes or voice transcripts. Get prioritized action checklists and importable <span className="font-mono text-emerald-400">.ics</span> events with zero OAuth setup.
          </p>
        </div>

        {/* Input Area */}
        <NoteInputArea
          notes={notes}
          setNotes={setNotes}
          aiEnabled={aiEnabled}
          appMode={appMode}
          imageBase64={imageBase64}
          imageMimeType={imageMimeType}
          onImageChange={handleImageChange}
          onProcess={() => processNotes(false)}
          onTryDemo={handleTryDemo}
          onResetWorkspace={handleResetWorkspace}
          onSelectSample={handleSelectSample}
          onVoiceStart={handleVoiceStart}
          onConfirmResultReset={confirmBeforeResultReset}
          hasResults={hasResults}
          isDemoUnmodified={isDemoUnmodified}
          isLoading={isLoading}
          validationError={validationError}
          setValidationError={setValidationError}
        />

        {/* Server Error Alert */}
        {serverError && (
          <div className="p-4 rounded-xl bg-rose-500/10 border border-rose-500/20 text-rose-300 text-xs flex items-center justify-between gap-3">
            <div className="flex items-center space-x-2">
              <AlertCircle className="w-4 h-4 text-rose-400 flex-shrink-0" />
              <span>{serverError}</span>
            </div>
            {serverErrorRetryable && (
              <button
                type="button"
                onClick={() => processNotes(true)}
                disabled={isLoading}
                className="inline-flex items-center space-x-1.5 text-xs font-medium px-2.5 py-1 rounded-md bg-rose-500/20 hover:bg-rose-500/30 text-rose-200 border border-rose-400/30 transition-colors cursor-pointer flex-shrink-0"
              >
                <RefreshCw className="w-3 h-3" />
                <span>Retry AI</span>
              </button>
            )}
          </div>
        )}

        {/* Results Section */}
        {hasProcessed && (
          <div className="space-y-4 animate-fadeIn">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-zinc-400 px-1">
              <div className="flex flex-wrap items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-400 flex-shrink-0" />
                <span className="font-medium text-zinc-200 whitespace-nowrap">Processing Complete</span>
                {isInteractiveDemo ? (
                  <span className="inline-flex items-center space-x-1.5 font-mono text-[11px] font-medium px-2.5 py-0.5 rounded-full border bg-cyan-500/15 text-cyan-300 border-cyan-500/30 whitespace-nowrap">
                    <Sparkles className="w-3 h-3 text-cyan-400" />
                    <span>Interactive Demo</span>
                  </span>
                ) : (
                  source && (
                    <span
                      className={`inline-flex items-center space-x-1.5 font-mono text-[11px] font-medium px-2.5 py-0.5 rounded-full border whitespace-nowrap ${
                        source === "llm"
                          ? "bg-emerald-500/10 text-emerald-400 border-emerald-500/20"
                          : "bg-amber-500/10 text-amber-400 border-amber-500/20"
                      }`}
                    >
                      <span
                        className={`w-1.5 h-1.5 rounded-full ${
                          source === "llm" ? "bg-emerald-400" : "bg-amber-400"
                        }`}
                      />
                      <span>
                        {source === "llm"
                          ? provider === "gemini"
                            ? "AI Mode (Gemini)"
                            : provider === "openai"
                            ? "AI Mode (OpenAI)"
                            : provider === "anthropic"
                            ? "AI Mode (Claude)"
                            : "AI Mode"
                          : "Offline Rule Mode"}
                      </span>
                    </span>
                  )
                )}
                {piiMaskedCount > 0 && (
                  <span className="inline-flex items-center space-x-1 font-mono text-[11px] font-medium px-2.5 py-0.5 rounded-full border bg-cyan-500/10 text-cyan-300 border-cyan-500/20 whitespace-nowrap">
                    <span>
                      {isInteractiveDemo
                        ? `🛡️ ${piiMaskedCount} PII masked locally`
                        : `🛡️ ${piiMaskedCount} PII masked locally before AI`}
                    </span>
                  </span>
                )}
              </div>
              <span className="text-[11px] text-zinc-500 whitespace-nowrap">
                Extracted {tasks.length} {tasks.length === 1 ? "task" : "tasks"} & {events.length} {events.length === 1 ? "event" : "events"}
              </span>
            </div>

            {source === "parser" && fallbackReason && (
              <div className="flex items-center justify-between gap-3 px-3.5 py-2 rounded-lg bg-amber-500/10 border border-amber-500/30 text-amber-300 text-xs">
                <div className="flex items-center space-x-2">
                  <AlertTriangle className="w-4 h-4 text-amber-400 flex-shrink-0" />
                  <span>
                    {fallbackReason === "OVERLOADED"
                      ? "AI is currently overloaded (503). Results below were processed using Offline Mode."
                      : fallbackReason === "RATE_LIMIT"
                      ? "AI rate limit reached (429). Switched to Offline Mode — please retry shortly."
                      : fallbackReason === "TIMEOUT"
                      ? "AI response took too long. Switched to Offline Mode so you don't have to wait."
                      : fallbackReason === "AUTH_ERROR"
                      ? "AI API key rejected (401/403). Please check your .env or AI Settings configuration."
                      : "AI service encountered an error. Results below were processed using Offline Mode."}
                    {imageBase64
                      ? " Image attachment was skipped in Offline Mode. Click Retry AI to process it."
                      : ""}
                  </span>
                </div>
                {fallbackReason !== "AUTH_ERROR" && (
                  <button
                    type="button"
                    onClick={() => processNotes(true)}
                    disabled={isLoading}
                    className="inline-flex items-center space-x-1.5 text-[11px] font-medium px-2.5 py-1 rounded-md bg-amber-500/20 hover:bg-amber-500/30 text-amber-200 border border-amber-400/40 transition-colors cursor-pointer flex-shrink-0"
                  >
                    <RefreshCw className="w-3 h-3" />
                    <span>Retry AI</span>
                  </button>
                )}
              </div>
            )}

            {isInteractiveDemo && (
              <div className="flex items-center space-x-2 px-3.5 py-2 rounded-lg bg-cyan-500/10 border border-cyan-500/25 text-cyan-200 text-xs">
                <Sparkles className="w-3.5 h-3.5 text-cyan-400 flex-shrink-0" />
                <span>
                  Interactive Demo active — try clicking &apos;Move to Next Free Slot&apos;, editing an event inline, or exporting .ics.
                </span>
              </div>
            )}

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 min-h-[380px]">
              <ActionItemsList
                tasks={tasks}
                scheduledEventIds={new Set(events.map(e => e.id))}
                onToggleTask={handleToggleTask}
                onUpdateTask={handleUpdateTask}
                onDeleteTask={handleDeleteTask}
                onAddTask={handleAddTask}
                onTimeboxTask={handleTimeboxTask}
              />
              <CalendarEventsList
                events={events}
                competingEventsById={competingEventsById}
                resolvedEventIds={resolvedEventIds}
                syncedExternalEventIds={syncedExternalEventIds}
                conflicts={conflicts}
                totalConflicts={totalConflicts}
                hasExternalIcalUrl={Boolean(icalUrl.trim())}
                isSyncingIcal={isSyncingIcal}
                icalSyncWarning={icalSyncWarning}
                onRefreshSync={() => void syncExternalIcalEvents(icalUrl)}
                onMoveToNextFreeSlot={handleMoveToNextFreeSlot}
                onUpdateEvent={handleUpdateEvent}
                onSetEventExportAction={handleSetEventExportAction}
                onMarkAllExportedIcs={handleMarkAllExportedIcs}
              />
            </div>
          </div>
        )}
      </main>

      <footer className="border-t border-zinc-900 py-4 px-4 text-center text-xs text-zinc-500">
        <p className="flex flex-wrap items-center justify-center gap-x-2 gap-y-1">
          <span>Built by Taufiqurrohman</span>
          <span aria-hidden="true">•</span>
          <a
            href="https://kodepro.id"
            target="_blank"
            rel="noopener noreferrer"
            className="text-zinc-300 hover:text-emerald-400 transition-colors"
          >
            kodepro.id
          </a>
          <span aria-hidden="true">•</span>
          <a
            href="https://github.com/afiqxeon/chaos-to-calendar"
            target="_blank"
            rel="noopener noreferrer"
            className="text-zinc-300 hover:text-cyan-400 transition-colors"
          >
            GitHub
          </a>
          <span aria-hidden="true">•</span>
          <span>Portfolio Project</span>
        </p>
      </footer>
    </div>
  );
};

