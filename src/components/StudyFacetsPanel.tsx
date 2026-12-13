"use client";

import React, { useState } from "react";
import { BookOpen, Compass, Layers, ChevronLeft, ChevronRight } from "lucide-react";
import type { Kab3DDocument, Kab3DFacet, Kab3DPartzuf } from "@/lib/dsl";

interface StudyFacetsPanelProps {
  doc: Kab3DDocument;
  activeFacet: Kab3DFacet | null;
  peelLevel: number;
  maxPeelLevel: number;
  expandedPartzufIds: string[];
  onChangePeelLevel: (level: number) => void;
  onToggleExpandAll: () => void;
  onSelectFacet: (facet: Kab3DFacet | null) => void;
  onFocusPartzuf: (partzuf: Kab3DPartzuf) => void;
}

export default function StudyFacetsPanel({
  doc,
  activeFacet,
  peelLevel,
  maxPeelLevel,
  expandedPartzufIds,
  onChangePeelLevel,
  onToggleExpandAll,
  onSelectFacet,
  onFocusPartzuf,
}: StudyFacetsPanelProps) {
  const [collapsed, setCollapsed] = useState(false);
  const [tab, setTab] = useState<"facets" | "partzufim">("facets");

  if (doc.facets.length === 0 && doc.partzufim.length === 0) {
    return null;
  }

  if (collapsed) {
    return (
      <button
        type="button"
        onClick={() => setCollapsed(false)}
        className="z-20 flex h-full w-9 shrink-0 flex-col items-center justify-center gap-2 border-r border-white/10 bg-obsidian-950/95 text-stone-400 hover:bg-obsidian-900 hover:text-gold-300"
        title="Open Study Facets & Hierarchy"
      >
        <ChevronRight className="h-4 w-4" />
        <span className="[writing-mode:vertical-rl] rotate-180 text-[10px] tracking-[0.2em] uppercase">
          Study Facets
        </span>
      </button>
    );
  }

  const orderedPartzufim = [...doc.partzufim].sort((a, b) => a.rank - b.rank);

  return (
    <aside className="z-20 flex w-[275px] shrink-0 flex-col border-r border-white/10 bg-obsidian-950/95">
      {/* Tabs + Collapse */}
      <div className="flex items-center border-b border-white/10">
        <button
          type="button"
          onClick={() => setTab("facets")}
          className={`flex flex-1 items-center justify-center gap-1.5 py-2.5 text-xs font-medium transition ${
            tab === "facets"
              ? "border-b-2 border-gold-400 text-gold-300 bg-gold-500/5"
              : "text-stone-400 hover:text-stone-200"
          }`}
        >
          <Compass className="h-3.5 w-3.5" />
          Study Facets
        </button>
        <button
          type="button"
          onClick={() => setTab("partzufim")}
          className={`flex flex-1 items-center justify-center gap-1.5 py-2.5 text-xs font-medium transition ${
            tab === "partzufim"
              ? "border-b-2 border-gold-400 text-gold-300 bg-gold-500/5"
              : "text-stone-400 hover:text-stone-200"
          }`}
        >
          <Layers className="h-3.5 w-3.5" />
          Partzufim ({orderedPartzufim.length})
        </button>
        <button
          type="button"
          onClick={() => setCollapsed(true)}
          className="px-2 py-2.5 text-stone-400 hover:text-stone-200"
          title="Collapse Study Panel"
        >
          <ChevronLeft className="h-4 w-4" />
        </button>
      </div>

      {/* Concentric Garment Peel Slider */}
      {orderedPartzufim.length > 1 && (
        <div className="border-b border-white/10 bg-obsidian-900/70 px-3 py-2.5">
          <div className="flex items-center justify-between text-[10px]">
            <span className="font-semibold uppercase tracking-wider text-gold-400">
              Peel Outer Garments
            </span>
            <span className="text-stone-300">
              {peelLevel} / {maxPeelLevel} layers
            </span>
          </div>
          <input
            type="range"
            min={1}
            max={maxPeelLevel}
            step={1}
            value={peelLevel}
            onChange={(e) => onChangePeelLevel(Number(e.target.value))}
            className="mt-1.5 w-full accent-gold-500"
          />
          <div className="mt-0.5 flex justify-between text-[9px] text-stone-400">
            <span>Inner Core (Atik)</span>
            <span>Outermost (Malchus)</span>
          </div>
          <button
            type="button"
            onClick={onToggleExpandAll}
            className="mt-2 w-full rounded-md border border-white/15 bg-obsidian-950/70 px-2 py-1 text-[10px] font-medium text-stone-200 transition hover:border-gold-400/60 hover:text-gold-300"
          >
            {expandedPartzufIds.length === orderedPartzufim.length
              ? "Collapse to Connection Junctions Only"
              : `Expand All 10 Sephirot (${expandedPartzufIds.length}/${orderedPartzufim.length} open)`}
          </button>
        </div>
      )}

      {/* Body */}
      <div className="flex-1 overflow-y-auto p-3 space-y-2">
        {tab === "facets" ? (
          <>
            {doc.facets.map((facet) => {
              const isActive = activeFacet?.id === facet.id;
              return (
                <button
                  key={facet.id}
                  type="button"
                  onClick={() => onSelectFacet(facet)}
                  className={`w-full rounded-lg border p-2.5 text-left transition ${
                    isActive
                      ? "border-gold-400/70 bg-gold-500/10"
                      : "border-white/10 bg-obsidian-900/60 hover:border-white/25 hover:bg-obsidian-900"
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <span className="font-serif text-xs font-semibold text-stone-100">
                      {facet.name}
                    </span>
                  </div>
                  {facet.hebrew && (
                    <div className="mt-0.5 text-[11px] text-gold-300/85">
                      {facet.hebrew}
                    </div>
                  )}
                  {facet.subtitle && (
                    <div className="mt-0.5 text-[10px] text-stone-400">
                      {facet.subtitle}
                    </div>
                  )}
                </button>
              );
            })}

            {/* Active Facet Study Notes */}
            {activeFacet && (
              <div className="mt-3 rounded-xl border border-gold-500/25 bg-obsidian-900/90 p-3">
                <div className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wider text-gold-400">
                  <BookOpen className="h-3 w-3" />
                  Study Guide
                </div>
                <p className="mt-1.5 text-[11px] leading-relaxed text-stone-300">
                  {activeFacet.description}
                </p>
                {activeFacet.studyNotes.length > 0 && (
                  <ul className="mt-2 space-y-1.5 border-t border-white/10 pt-2 text-[11px] leading-snug text-stone-300">
                    {activeFacet.studyNotes.map((note, idx) => (
                      <li key={idx} className="flex gap-1.5">
                        <span className="text-gold-400">•</span>
                        <span>{note}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            )}
          </>
        ) : (
          <div className="space-y-1.5">
            <div className="px-1 text-[10px] uppercase tracking-wider text-stone-500">
              Top → Bottom Hierarchy
            </div>
            {orderedPartzufim.map((p) => {
              const orientationLabel =
                p.orientation === "back"
                  ? "Back (-Z)"
                  : p.orientation === "front"
                  ? "Front (+Z)"
                  : p.orientation === "right"
                  ? "Right (+X)"
                  : p.orientation === "left"
                  ? "Left (-X)"
                  : "Center";

              return (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => onFocusPartzuf(p)}
                  className="w-full rounded-lg border border-white/10 bg-obsidian-900/60 p-2.5 text-left transition hover:border-gold-400/50 hover:bg-obsidian-900"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        className="h-2.5 w-2.5 shrink-0 rounded-full"
                        style={{ backgroundColor: p.color }}
                      />
                      <span className="truncate font-serif text-xs font-semibold text-stone-100">
                        {p.rank}. {p.name}
                      </span>
                    </div>
                    <span className="shrink-0 rounded bg-white/5 px-1.5 py-0.5 text-[9px] text-stone-400">
                      {orientationLabel}
                    </span>
                  </div>
                  <div className="mt-0.5 flex items-center justify-between text-[10px] text-stone-400">
                    <span className="truncate">{p.persona}</span>
                    <span className="shrink-0 text-stone-300">{p.hebrew}</span>
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </div>
    </aside>
  );
}
