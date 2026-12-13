"use client";

import React from "react";
import { X, Sparkles, Compass, Link2 } from "lucide-react";
import type { SelectedEntity } from "./Kab3DViewport";
import type { Kab3DDocument } from "@/lib/dsl";

interface InspectorCardProps {
  selected: SelectedEntity;
  doc: Kab3DDocument;
  onClose: () => void;
  onAskAbout: (prompt: string) => void;
}

export default function InspectorCard({
  selected,
  doc,
  onClose,
  onAskAbout,
}: InspectorCardProps) {
  if (!selected) return null;

  if (selected.type === "node") {
    const node = selected.item;
    const connectedEdges = doc.edges.filter(
      (e) => e.from === node.id || e.to === node.id
    );
    const attrs = node.attributes;

    return (
      <div className="pointer-events-auto w-80 max-h-[60vh] overflow-y-auto rounded-xl border border-gold-500/30 bg-obsidian-900/92 p-4 shadow-2xl backdrop-blur-md">
        <div className="flex items-start justify-between gap-2">
          <div>
            <div className="flex items-center gap-2">
              <span
                className="inline-block h-3 w-3 rounded-full shadow"
                style={{ backgroundColor: node.color }}
              />
              <h3 className="font-serif text-base font-semibold tracking-wide text-gold-300">
                {node.name}
              </h3>
              {node.hebrew && (
                <span className="text-base font-medium text-slate-200">
                  {node.hebrew}
                </span>
              )}
            </div>
            {node.meaning && (
              <p className="mt-0.5 text-xs text-slate-400">{node.meaning}</p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-md p-1 text-slate-400 hover:bg-white/10 hover:text-slate-100"
            aria-label="Close inspector"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {attrs.summary && (
          <p className="mt-3 text-xs leading-relaxed text-slate-300">
            {attrs.summary}
          </p>
        )}

        <div className="mt-3 grid grid-cols-2 gap-x-3 gap-y-1.5 border-t border-white/10 pt-3 text-[11px]">
          {attrs.divineName && (
            <div>
              <span className="text-slate-500">Divine Name</span>
              <div className="font-medium text-gold-300">
                {attrs.divineName}{" "}
                {attrs.divineNameHebrew && (
                  <span className="text-slate-300">({attrs.divineNameHebrew})</span>
                )}
              </div>
            </div>
          )}
          {attrs.soulLevel && (
            <div>
              <span className="text-slate-500">Soul Level</span>
              <div className="font-medium text-slate-200">{attrs.soulLevel}</div>
            </div>
          )}
          {attrs.element && (
            <div>
              <span className="text-slate-500">Element</span>
              <div className="font-medium text-slate-200">{attrs.element}</div>
            </div>
          )}
          {attrs.angelicOrder && (
            <div>
              <span className="text-slate-500">Angelic Order</span>
              <div className="font-medium text-slate-200">{attrs.angelicOrder}</div>
            </div>
          )}
          {attrs.bodyPart && (
            <div>
              <span className="text-slate-500">Body Axis</span>
              <div className="font-medium text-slate-200">{attrs.bodyPart}</div>
            </div>
          )}
          {attrs.omerDay && (
            <div>
              <span className="text-slate-500">Sefirat HaOmer</span>
              <div className="font-medium text-slate-200">{attrs.omerDay}</div>
            </div>
          )}
        </div>

        <div className="mt-3 flex items-center gap-3 border-t border-white/10 pt-2.5 text-[11px] text-slate-400">
          <span className="flex items-center gap-1">
            <Compass className="h-3 w-3 text-gold-400" />
            [{node.position.map((v) => v.toFixed(1)).join(", ")}]
          </span>
          <span className="flex items-center gap-1">
            <Link2 className="h-3 w-3 text-gold-400" />
            {connectedEdges.length} channels
          </span>
        </div>

        {attrs.sources && attrs.sources.length > 0 && (
          <div className="mt-2 text-[10px] text-slate-500">
            Sources: {attrs.sources.join(" • ")}
          </div>
        )}

        <button
          type="button"
          onClick={() =>
            onAskAbout(
              `Explain the deeper Kabbalistic role of ${node.name} (${node.hebrew}) in this structure and suggest a 3D visual enhancement for it.`
            )
          }
          className="mt-3 flex w-full items-center justify-center gap-1.5 rounded-lg border border-gold-500/40 bg-gold-500/10 px-3 py-1.5 text-xs font-medium text-gold-300 transition hover:bg-gold-500/20"
        >
          <Sparkles className="h-3.5 w-3.5" />
          Explore {node.name} with AI Scholar
        </button>
      </div>
    );
  }

  // Edge selected
  const edge = selected.item;
  const fromNode = doc.nodes.find((n) => n.id === edge.from);
  const toNode = doc.nodes.find((n) => n.id === edge.to);

  return (
    <div className="pointer-events-auto w-80 rounded-xl border border-gold-500/30 bg-obsidian-900/92 p-4 shadow-2xl backdrop-blur-md">
      <div className="flex items-start justify-between gap-2">
        <div>
          <div className="flex items-center gap-2">
            {edge.hebrewLetter && (
              <span
                className="flex h-6 w-6 items-center justify-center rounded-full border text-sm font-semibold"
                style={{
                  borderColor: edge.color,
                  color: edge.color,
                }}
              >
                {edge.hebrewLetter}
              </span>
            )}
            <h3 className="font-serif text-sm font-semibold text-gold-300">
              {edge.label || `${fromNode?.name ?? edge.from} → ${toNode?.name ?? edge.to}`}
            </h3>
          </div>
          <p className="mt-1 text-[11px] text-slate-400">
            {fromNode?.name ?? edge.from} → {toNode?.name ?? edge.to}
            {edge.letterName ? ` • Letter ${edge.letterName} (${edge.letterType})` : ""}
          </p>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="rounded-md p-1 text-slate-400 hover:bg-white/10 hover:text-slate-100"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {edge.description && (
        <p className="mt-2.5 text-xs leading-relaxed text-slate-300">
          {edge.description}
        </p>
      )}

      <div className="mt-3 flex flex-wrap gap-1.5 text-[10px] text-slate-400">
        <span className="rounded bg-white/5 px-2 py-0.5">kind: {edge.kind}</span>
        <span className="rounded bg-white/5 px-2 py-0.5">curve: {edge.curve}</span>
        <span className="rounded bg-white/5 px-2 py-0.5">flow: {edge.direction}</span>
      </div>

      <button
        type="button"
        onClick={() =>
          onAskAbout(
            `Explain the channel connecting ${fromNode?.name ?? edge.from} and ${toNode?.name ?? edge.to} (${edge.letterName || edge.id}) and how it functions in this tradition.`
          )
        }
        className="mt-3 flex w-full items-center justify-center gap-1.5 rounded-lg border border-gold-500/40 bg-gold-500/10 px-3 py-1.5 text-xs font-medium text-gold-300 transition hover:bg-gold-500/20"
      >
        <Sparkles className="h-3.5 w-3.5" />
        Ask AI Scholar about this path
      </button>
    </div>
  );
}
