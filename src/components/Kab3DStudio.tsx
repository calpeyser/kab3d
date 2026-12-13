"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  Cloud,
  Code2,
  Eye,
  Layers,
  MessageSquare,
  PanelRightClose,
  PanelRightOpen,
  Redo2,
  Save,
  Sparkles,
  Undo2,
  Check,
  Loader2,
  Copy,
  HardDrive,
} from "lucide-react";
import {
  Kab3DDocument,
  Kab3DFacet,
  Kab3DPartzuf,
  Kab3DView,
  PRESET_ATZILUT_PARTZUFIM,
} from "@/lib/dsl";
import type { StoredStructureSummary } from "@/lib/storage";
import Kab3DViewport, {
  SelectedEntity,
  ViewportLayers,
} from "./Kab3DViewport";
import InspectorCard from "./InspectorCard";
import ChatPanel from "./ChatPanel";
import DslEditorPanel from "./DslEditorPanel";
import StudyFacetsPanel from "./StudyFacetsPanel";

interface Kab3DStudioProps {
  initialDoc: Kab3DDocument;
  initialStructures: StoredStructureSummary[];
  initialStorageMode: "vercel-blob" | "local-fallback";
}

export default function Kab3DStudio({
  initialDoc,
  initialStructures,
  initialStorageMode,
}: Kab3DStudioProps) {
  const [doc, setDoc] = useState<Kab3DDocument>(initialDoc);
  const [undoStack, setUndoStack] = useState<Kab3DDocument[]>([]);
  const [redoStack, setRedoStack] = useState<Kab3DDocument[]>([]);

  const [structures, setStructures] =
    useState<StoredStructureSummary[]>(initialStructures);
  const [storageMode, setStorageMode] = useState(initialStorageMode);

  const [selected, setSelected] = useState<SelectedEntity>(null);
  const [activeView, setActiveView] = useState<Kab3DView | null>(null);
  const [activeFacet, setActiveFacet] = useState<Kab3DFacet | null>(
    () => initialDoc.facets[0] ?? null
  );
  const maxPeelLevel = Math.max(
    1,
    ...initialDoc.partzufim.map((p) => p.rank),
    ...doc.partzufim.map((p) => p.rank)
  );
  const [peelLevel, setPeelLevel] = useState<number>(() =>
    Math.max(1, ...initialDoc.partzufim.map((p) => p.rank))
  );
  const [expandedPartzufIds, setExpandedPartzufIds] = useState<string[]>([]);

  const [rightOpen, setRightOpen] = useState(true);
  const [rightTab, setRightTab] = useState<"chat" | "dsl">("chat");
  const [layersOpen, setLayersOpen] = useState(false);

  const [layers, setLayers] = useState<ViewportLayers>({
    showLabels: true,
    showHebrew: true,
    showPartzufFrames: true,
    showKedushahStrata: true,
    showInternalLabels: false,
    showDepthAxis: false,
    showPillars: true,
    showWorlds: true,
    showGroups: true,
    showPathLetters: true,
    animateFlow: false,
    enableBloom: false,
  });

  const [saving, setSaving] = useState(false);
  const [saveToast, setSaveToast] = useState<string | null>(null);
  const [loadingId, setLoadingId] = useState<string | null>(null);
  const [externalPrompt, setExternalPrompt] = useState<string | null>(null);

  // Save As modal state
  const [saveModalOpen, setSaveModalOpen] = useState(false);
  const [saveSlug, setSaveSlug] = useState(doc.metadata.id);
  const [saveTitle, setSaveTitle] = useState(doc.metadata.title);

  useEffect(() => {
    setSaveSlug(doc.metadata.id);
    setSaveTitle(doc.metadata.title);
  }, [doc.metadata.id, doc.metadata.title]);

  const refreshStructures = useCallback(async () => {
    try {
      const res = await fetch("/api/structures", { cache: "no-store" });
      if (!res.ok) return;
      const data = await res.json();
      setStructures(data.items ?? []);
      if (data.storageMode) setStorageMode(data.storageMode);
    } catch {
      // Ignore refresh error
    }
  }, []);

  const pushDocument = useCallback(
    (nextDoc: Kab3DDocument) => {
      setUndoStack((prev) => [...prev.slice(-24), doc]);
      setRedoStack([]);
      setDoc(nextDoc);
      setSelected(null);
    },
    [doc]
  );

  const handleUndo = () => {
    if (undoStack.length === 0) return;
    const previous = undoStack[undoStack.length - 1];
    setUndoStack((prev) => prev.slice(0, -1));
    setRedoStack((prev) => [...prev, doc]);
    setDoc(previous);
    setSelected(null);
  };

  const handleRedo = () => {
    if (redoStack.length === 0) return;
    const next = redoStack[redoStack.length - 1];
    setRedoStack((prev) => prev.slice(0, -1));
    setUndoStack((prev) => [...prev, doc]);
    setDoc(next);
    setSelected(null);
  };

  const handleSelectStructure = async (id: string) => {
    setLoadingId(id);
    try {
      const res = await fetch(`/api/structures/${encodeURIComponent(id)}`, {
        cache: "no-store",
      });
      if (!res.ok) throw new Error("Failed to load structure");
      const data = await res.json();
      if (data.doc) {
        const loadedDoc = data.doc as Kab3DDocument;
        pushDocument(loadedDoc);
        setActiveFacet(loadedDoc.facets?.[0] ?? null);
        setPeelLevel(Math.max(1, ...loadedDoc.partzufim.map((p) => p.rank)));
        const firstView = loadedDoc.views?.[0] ?? null;
        setActiveView(firstView);
        const url = new URL(window.location.href);
        url.searchParams.set("structure", id);
        window.history.replaceState({}, "", url.toString());
      }
    } catch {
      setSaveToast("Failed to load structure");
      setTimeout(() => setSaveToast(null), 2500);
    } finally {
      setLoadingId(null);
    }
  };

  const handleSave = async (overrideId?: string, overrideTitle?: string) => {
    setSaving(true);
    try {
      const cleanId = (overrideId ?? doc.metadata.id)
        .toLowerCase()
        .replace(/[^a-z0-9-_]+/g, "-")
        .replace(/^-+|-+$/g, "") || "kab3d-structure";

      const toSave: Kab3DDocument = {
        ...doc,
        metadata: {
          ...doc.metadata,
          id: cleanId,
          title: overrideTitle?.trim() || doc.metadata.title,
          updatedAt: new Date().toISOString(),
        },
      };

      const res = await fetch("/api/structures", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ document: toSave }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Save failed");
      }

      setDoc(toSave);
      setSaveModalOpen(false);
      await refreshStructures();

      const url = new URL(window.location.href);
      url.searchParams.set("structure", cleanId);
      window.history.replaceState({}, "", url.toString());

      setSaveToast(
        data.storageMode === "vercel-blob"
          ? `Saved "${cleanId}" to Vercel Blob`
          : `Saved "${cleanId}" locally`
      );
      setTimeout(() => setSaveToast(null), 3000);
    } catch (err) {
      setSaveToast(err instanceof Error ? err.message : "Save failed");
      setTimeout(() => setSaveToast(null), 3000);
    } finally {
      setSaving(false);
    }
  };

  const handleCopyShareLink = async () => {
    const url = new URL(window.location.href);
    url.searchParams.set("structure", doc.metadata.id);
    await navigator.clipboard.writeText(url.toString());
    setSaveToast("Share link copied to clipboard");
    setTimeout(() => setSaveToast(null), 2200);
  };

  const toggleLayer = (key: keyof ViewportLayers) => {
    setLayers((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const handleToggleExpandPartzuf = (partzufId: string) => {
    setExpandedPartzufIds((prev) =>
      prev.includes(partzufId)
        ? prev.filter((id) => id !== partzufId)
        : [...prev, partzufId]
    );
  };

  const handleToggleExpandAll = () => {
    if (expandedPartzufIds.length === doc.partzufim.length) {
      setExpandedPartzufIds([]);
    } else {
      setExpandedPartzufIds(doc.partzufim.map((p) => p.id));
    }
  };

  const handleFocusPartzuf = (partzuf: Kab3DPartzuf) => {
    setSelected({ type: "partzuf", item: partzuf });
    if (partzuf.rank > peelLevel) setPeelLevel(partzuf.rank);
    setExpandedPartzufIds((prev) =>
      prev.includes(partzuf.id) ? prev : [...prev, partzuf.id]
    );
    const r = partzuf.shellRadius ?? 0;
    const az = ((partzuf.azimuthDeg ?? 0) * Math.PI) / 180;
    const targetPos: [number, number, number] = [
      partzuf.origin[0] + (r > 1.15 ? Math.sin(az) * r * 0.5 : 0),
      partzuf.origin[1],
      partzuf.origin[2] + (r > 1.15 ? Math.cos(az) * r * 0.5 : 0),
    ];
    const dist = Math.max(8.5, r + 6.5);
    const camPos: [number, number, number] = [
      Number((Math.sin(az + 0.35) * dist).toFixed(2)),
      Number((partzuf.origin[1] + 1.8).toFixed(2)),
      Number((Math.cos(az + 0.35) * dist).toFixed(2)),
    ];
    setActiveFacet({
      id: `focus-${partzuf.id}`,
      name: `${partzuf.name} (${partzuf.hebrew})`,
      hebrew: partzuf.hebrew,
      category: "partzuf_detail",
      subtitle: partzuf.persona,
      description: partzuf.description,
      studyNotes: partzuf.sources.length
        ? [`Sources: ${partzuf.sources.join(" • ")}`]
        : [],
      camera: { position: camPos, target: targetPos },
      highlightPartzufIds: [partzuf.id],
      highlightNodeIds: [],
      highlightEdgeScopes: [],
      showInternalLabels: true,
      showDepthAxis:
        partzuf.orientation === "back" || partzuf.orientation === "front",
    });
  };

  return (
    <div className="flex h-screen w-screen flex-col overflow-hidden bg-obsidian-950 text-slate-100">
      {/* Top Studio Header */}
      <header className="z-20 flex h-14 shrink-0 items-center justify-between gap-3 border-b border-white/10 bg-obsidian-950/95 px-4 backdrop-blur-md">
        <div className="flex items-center gap-3 min-w-0">
          <div className="flex items-center gap-2">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg border border-gold-500/40 bg-gold-500/10 text-gold-400">
              <Sparkles className="h-4 w-4" />
            </div>
            <div className="leading-none">
              <span className="font-serif text-sm font-bold tracking-[0.18em] text-gold-300">
                KAB3D
              </span>
              <div className="text-[10px] text-slate-400">
                Kabbalistic 3D DSL Studio
              </div>
            </div>
          </div>

          <div className="h-6 w-px bg-white/10" />

          {/* Structure Selector */}
          <div className="flex items-center gap-2 min-w-0">
            <select
              value={doc.metadata.id}
              onChange={(e) => void handleSelectStructure(e.target.value)}
              disabled={Boolean(loadingId)}
              className="max-w-[260px] truncate rounded-lg border border-white/15 bg-obsidian-900 px-2.5 py-1.5 text-xs font-medium text-slate-100 focus:border-gold-400/60 focus:outline-none"
            >
              {!structures.some((s) => s.id === doc.metadata.id) && (
                <option value={doc.metadata.id}>
                  {doc.metadata.title} (unsaved)
                </option>
              )}
              {structures.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.title} [{s.source === "vercel-blob" ? "Blob" : s.source}]
                </option>
              ))}
            </select>
            {loadingId && (
              <Loader2 className="h-3.5 w-3.5 animate-spin text-gold-400" />
            )}
          </div>
        </div>

        {/* Center/Right Actions */}
        <div className="flex items-center gap-2">
          <span
            className="hidden items-center gap-1 rounded-full border border-white/10 bg-obsidian-900 px-2.5 py-1 text-[10px] text-slate-400 md:inline-flex"
            title="Active persistence backend"
          >
            {storageMode === "vercel-blob" ? (
              <>
                <Cloud className="h-3 w-3 text-emerald-400" />
                Vercel Blob
              </>
            ) : (
              <>
                <HardDrive className="h-3 w-3 text-amber-400" />
                Local Mode
              </>
            )}
          </span>

          <div className="flex items-center rounded-lg border border-white/10 bg-obsidian-900">
            <button
              type="button"
              onClick={handleUndo}
              disabled={undoStack.length === 0}
              className="p-1.5 text-slate-300 hover:bg-white/10 disabled:opacity-30"
              title="Undo"
            >
              <Undo2 className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={handleRedo}
              disabled={redoStack.length === 0}
              className="border-l border-white/10 p-1.5 text-slate-300 hover:bg-white/10 disabled:opacity-30"
              title="Redo"
            >
              <Redo2 className="h-3.5 w-3.5" />
            </button>
          </div>

          <button
            type="button"
            onClick={() => void handleSave()}
            disabled={saving}
            className="flex items-center gap-1.5 rounded-lg bg-gold-500 px-3 py-1.5 text-xs font-semibold text-obsidian-950 transition hover:bg-gold-400 disabled:opacity-50"
          >
            {saving ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Save className="h-3.5 w-3.5" />
            )}
            Save
          </button>

          <button
            type="button"
            onClick={() => setSaveModalOpen(true)}
            className="hidden rounded-lg border border-white/15 px-2.5 py-1.5 text-xs text-slate-200 hover:bg-white/10 sm:inline-flex"
          >
            Save As…
          </button>

          <button
            type="button"
            onClick={() => void handleCopyShareLink()}
            className="rounded-lg border border-white/15 p-1.5 text-slate-300 hover:bg-white/10"
            title="Copy shareable structure link"
          >
            <Copy className="h-3.5 w-3.5" />
          </button>

          <button
            type="button"
            onClick={() => setRightOpen((o) => !o)}
            className="rounded-lg border border-white/15 p-1.5 text-slate-300 hover:bg-white/10"
            title={rightOpen ? "Hide Scholar & DSL Drawer" : "Open Scholar & DSL Drawer"}
          >
            {rightOpen ? (
              <PanelRightClose className="h-4 w-4" />
            ) : (
              <PanelRightOpen className="h-4 w-4" />
            )}
          </button>
        </div>
      </header>

      {/* Main Split Workspace */}
      <div className="relative flex flex-1 min-h-0 overflow-hidden">
        {/* Left Study Facets & Partzufim Navigator */}
        <StudyFacetsPanel
          doc={doc}
          activeFacet={activeFacet}
          peelLevel={peelLevel}
          maxPeelLevel={maxPeelLevel}
          expandedPartzufIds={expandedPartzufIds}
          onChangePeelLevel={setPeelLevel}
          onToggleExpandAll={handleToggleExpandAll}
          onSelectFacet={(facet) => {
            if (facet) {
              setPeelLevel(maxPeelLevel);
              setActiveFacet({ ...facet });
            } else {
              setActiveFacet(null);
            }
          }}
          onFocusPartzuf={handleFocusPartzuf}
        />

        {/* 3D Viewport Area */}
        <main className="relative flex-1 min-w-0">
          <Kab3DViewport
            doc={doc}
            layers={layers}
            selected={selected}
            activeFacet={activeFacet}
            activeView={activeView}
            peelLevel={peelLevel}
            expandedPartzufIds={expandedPartzufIds}
            onToggleExpandPartzuf={handleToggleExpandPartzuf}
            onSelect={setSelected}
          />

          {/* Top-Left Overlay: Title & Layers Toggle */}
          <div className="pointer-events-none absolute top-4 left-4 flex flex-col gap-2">
            <div className="pointer-events-auto max-w-sm rounded-xl border border-white/10 bg-obsidian-950/75 px-3.5 py-2.5 backdrop-blur-md">
              <div className="font-serif text-sm font-semibold text-gold-300">
                {doc.metadata.title}
              </div>
              {doc.metadata.subtitle && (
                <div className="text-xs text-slate-300">
                  {doc.metadata.subtitle}
                </div>
              )}
              <div className="mt-1 flex items-center gap-2 text-[10px] text-slate-400">
                {doc.partzufim.length > 0 && (
                  <>
                    <span>{doc.partzufim.length} Partzufim</span>
                    <span>•</span>
                  </>
                )}
                <span>{doc.nodes.length} Sephirot</span>
                <span>•</span>
                <span>{doc.edges.length} channels</span>
              </div>
            </div>

            <div className="pointer-events-auto relative">
              <button
                type="button"
                onClick={() => setLayersOpen((v) => !v)}
                className="flex items-center gap-1.5 rounded-lg border border-white/15 bg-obsidian-950/80 px-2.5 py-1.5 text-xs text-slate-200 backdrop-blur-md hover:border-gold-400/50"
              >
                <Layers className="h-3.5 w-3.5 text-gold-400" />
                Display Layers
              </button>

              {layersOpen && (
                <div className="mt-1.5 w-52 space-y-1 rounded-xl border border-white/15 bg-obsidian-900/95 p-2.5 text-xs shadow-2xl backdrop-blur-md">
                  {(
                    [
                      ["showLabels", "Partzuf & Node Labels"],
                      ["showKedushahStrata", "Kedushah Strata & Klipah"],
                      ["showInternalLabels", "All 70 Sephirot Labels"],
                      ["showHebrew", "Hebrew Script"],
                      ["showPartzufFrames", "Partzuf Envelopes"],
                      ["showDepthAxis", "Back ↔ Front Axis"],
                      ["showPathLetters", "Path Hebrew Letters"],
                      ["showPillars", "Central Axis (Kav)"],
                      ["showWorlds", "Planes (Chazeh / Olamot)"],
                      ["showGroups", "Triad Auras"],
                      ["animateFlow", "Subtle Flow Markers"],
                      ["enableBloom", "Soft Glow (Bloom)"],
                    ] as [keyof ViewportLayers, string][]
                  ).map(([key, label]) => (
                    <label
                      key={key}
                      className="flex cursor-pointer items-center justify-between rounded px-1.5 py-1 hover:bg-white/5"
                    >
                      <span className="text-slate-200">{label}</span>
                      <input
                        type="checkbox"
                        checked={layers[key]}
                        onChange={() => toggleLayer(key)}
                        className="accent-gold-500"
                      />
                    </label>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Bottom-Left: Selected Entity Inspector */}
          <div className="pointer-events-none absolute bottom-4 left-4 z-10">
            <InspectorCard
              selected={selected}
              doc={doc}
              onClose={() => setSelected(null)}
              onAskAbout={(prompt) => {
                setRightOpen(true);
                setRightTab("chat");
                setExternalPrompt(prompt);
              }}
            />
          </div>

          {/* Bottom-Right: Kedushah Gradient Metric Legend */}
          {doc.kedushahLevels.length > 0 && (
            <div className="pointer-events-none absolute right-4 bottom-16 z-10 hidden rounded-xl border border-white/10 bg-obsidian-950/82 px-3 py-2.5 text-[10px] backdrop-blur-md sm:block">
              <div className="font-serif text-[10px] font-semibold tracking-wider uppercase text-gold-300">
                Kedushah Metric
              </div>
              <div className="mt-1.5 space-y-1 text-stone-300">
                <div className="flex items-center gap-2">
                  <span className="h-2 w-2 rounded-full bg-[#ede7d9]" />
                  <span>▲ Up &amp; ● In = Higher Kedushah</span>
                </div>
                <div className="flex items-center gap-2">
                  <span className="h-0.5 w-3 bg-[#b8944f]" />
                  <span>Horizontal = Analogous Kedushah</span>
                </div>
                <div className="flex items-center gap-2">
                  <span className="h-2 w-2 rounded-full border border-dashed border-[#9c4747] bg-[#9c4747]/40" />
                  <span className="text-red-300/90">
                    ▼ Down &amp; ○ Out = Klipah Periphery
                  </span>
                </div>
              </div>
            </div>
          )}

          {/* Bottom-Center: Camera View Presets */}
          {doc.views.length > 0 && (
            <div className="pointer-events-auto absolute bottom-4 left-1/2 z-10 flex -translate-x-1/2 flex-wrap items-center gap-1.5 rounded-full border border-white/15 bg-obsidian-950/80 px-2.5 py-1.5 backdrop-blur-md">
              <Eye className="ml-1 h-3.5 w-3.5 text-gold-400" />
              {doc.views.map((view) => (
                <button
                  key={view.id}
                  type="button"
                  onClick={() => setActiveView({ ...view })}
                  className="rounded-full px-2.5 py-0.5 text-[11px] text-slate-200 transition hover:bg-gold-500/20 hover:text-gold-300"
                  title={view.description}
                >
                  {view.name}
                </button>
              ))}
            </div>
          )}

          {/* Save Toast */}
          {saveToast && (
            <div className="pointer-events-none absolute top-4 right-4 z-30 flex items-center gap-1.5 rounded-lg border border-gold-500/40 bg-obsidian-900/95 px-3 py-2 text-xs text-gold-200 shadow-xl backdrop-blur-md">
              <Check className="h-3.5 w-3.5 text-emerald-400" />
              {saveToast}
            </div>
          )}
        </main>

        {/* Right Drawer: AI Scholar (Grok) + Serialized DSL */}
        {rightOpen && (
          <aside className="z-20 flex w-[380px] shrink-0 flex-col border-l border-white/10 bg-obsidian-950/95 lg:w-[420px]">
            <div className="flex border-b border-white/10">
              <button
                type="button"
                onClick={() => setRightTab("chat")}
                className={`flex flex-1 items-center justify-center gap-1.5 py-2.5 text-xs font-medium transition ${
                  rightTab === "chat"
                    ? "border-b-2 border-gold-400 text-gold-300 bg-gold-500/5"
                    : "text-slate-400 hover:text-slate-200"
                }`}
              >
                <MessageSquare className="h-3.5 w-3.5" />
                AI Scholar (Grok)
              </button>
              <button
                type="button"
                onClick={() => setRightTab("dsl")}
                className={`flex flex-1 items-center justify-center gap-1.5 py-2.5 text-xs font-medium transition ${
                  rightTab === "dsl"
                    ? "border-b-2 border-gold-400 text-gold-300 bg-gold-500/5"
                    : "text-slate-400 hover:text-slate-200"
                }`}
              >
                <Code2 className="h-3.5 w-3.5" />
                Serialized DSL
              </button>
            </div>

            <div className="flex-1 min-h-0">
              {rightTab === "chat" ? (
                <ChatPanel
                  doc={doc}
                  externalPrompt={externalPrompt}
                  onConsumeExternalPrompt={() => setExternalPrompt(null)}
                  onApplyDocument={(next) => pushDocument(next)}
                />
              ) : (
                <DslEditorPanel
                  doc={doc}
                  onApplyDocument={(next) => pushDocument(next)}
                />
              )}
            </div>
          </aside>
        )}
      </div>

      {/* Save As / Fork Modal */}
      {saveModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm">
          <div className="w-full max-w-md rounded-2xl border border-gold-500/30 bg-obsidian-900 p-5 shadow-2xl">
            <h2 className="font-serif text-base font-semibold text-gold-300">
              Save Structure to Vercel Blob
            </h2>
            <p className="mt-1 text-xs text-slate-400">
              Give this serialized Kab3D DSL structure a unique slug and title.
            </p>

            <div className="mt-4 space-y-3">
              <div>
                <label className="block text-[11px] font-medium text-slate-300">
                  Structure ID (slug)
                </label>
                <input
                  type="text"
                  value={saveSlug}
                  onChange={(e) => setSaveSlug(e.target.value)}
                  placeholder="my-sephirot-study"
                  className="mt-1 w-full rounded-lg border border-white/15 bg-obsidian-950 px-3 py-2 font-mono text-xs text-slate-100 focus:border-gold-400/60 focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-[11px] font-medium text-slate-300">
                  Title
                </label>
                <input
                  type="text"
                  value={saveTitle}
                  onChange={(e) => setSaveTitle(e.target.value)}
                  placeholder="My Seven Sephirot Study"
                  className="mt-1 w-full rounded-lg border border-white/15 bg-obsidian-950 px-3 py-2 text-xs text-slate-100 focus:border-gold-400/60 focus:outline-none"
                />
              </div>
            </div>

            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setSaveModalOpen(false)}
                className="rounded-lg border border-white/15 px-3 py-1.5 text-xs text-slate-300 hover:bg-white/10"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={saving || !saveSlug.trim()}
                onClick={() => void handleSave(saveSlug, saveTitle)}
                className="flex items-center gap-1.5 rounded-lg bg-gold-500 px-4 py-1.5 text-xs font-semibold text-obsidian-950 hover:bg-gold-400 disabled:opacity-40"
              >
                {saving && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                Save Structure
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export { PRESET_ATZILUT_PARTZUFIM };
