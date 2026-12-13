"use client";

import React, { useEffect, useState } from "react";
import {
  Check,
  Copy,
  Download,
  Upload,
  AlertTriangle,
  Play,
  BookOpen,
} from "lucide-react";
import {
  Kab3DDocument,
  parseKab3D,
  serializeKab3D,
  ValidationIssue,
} from "@/lib/dsl";

interface DslEditorPanelProps {
  doc: Kab3DDocument;
  onApplyDocument: (nextDoc: Kab3DDocument, reason: string) => void;
}

export default function DslEditorPanel({
  doc,
  onApplyDocument,
}: DslEditorPanelProps) {
  const [text, setText] = useState(() => serializeKab3D(doc));
  const [errors, setErrors] = useState<ValidationIssue[]>([]);
  const [dirty, setDirty] = useState(false);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    setText(serializeKab3D(doc));
    setErrors([]);
    setDirty(false);
  }, [doc]);

  const handleChange = (nextText: string) => {
    setText(nextText);
    setDirty(true);
    const res = parseKab3D(nextText);
    setErrors(res.ok ? [] : res.errors);
  };

  const handleApply = () => {
    const res = parseKab3D(text);
    if (!res.ok) {
      setErrors(res.errors);
      return;
    }
    onApplyDocument(res.doc, "Manual DSL edit");
    setDirty(false);
  };

  const handleCopy = async () => {
    await navigator.clipboard.writeText(text);
    setCopied(true);
    setTimeout(() => setCopied(false), 1600);
  };

  const handleDownload = () => {
    const blob = new Blob([text], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${doc.metadata.id}.kab3d.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleImport = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const content = String(reader.result || "");
      const parsed = parseKab3D(content);
      setText(content);
      if (parsed.ok) {
        setErrors([]);
        onApplyDocument(parsed.doc, `Imported ${file.name}`);
      } else {
        setErrors(parsed.errors);
        setDirty(true);
      }
    };
    reader.readAsText(file);
    e.target.value = "";
  };

  return (
    <div className="flex h-full flex-col">
      {/* Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 bg-obsidian-950/60 px-3 py-2">
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={handleApply}
            disabled={!dirty || errors.length > 0}
            className="flex items-center gap-1 rounded-lg bg-gold-500 px-2.5 py-1 text-xs font-semibold text-obsidian-950 transition hover:bg-gold-400 disabled:opacity-40"
          >
            <Play className="h-3 w-3" />
            Apply DSL
          </button>
          <button
            type="button"
            onClick={handleCopy}
            className="flex items-center gap-1 rounded-lg border border-white/15 px-2 py-1 text-xs text-slate-300 hover:bg-white/10"
            title="Copy serialized DSL JSON"
          >
            {copied ? (
              <Check className="h-3 w-3 text-emerald-400" />
            ) : (
              <Copy className="h-3 w-3" />
            )}
            {copied ? "Copied" : "Copy"}
          </button>
          <button
            type="button"
            onClick={handleDownload}
            className="flex items-center gap-1 rounded-lg border border-white/15 px-2 py-1 text-xs text-slate-300 hover:bg-white/10"
            title="Export .kab3d.json"
          >
            <Download className="h-3 w-3" />
            Export
          </button>
          <label className="flex cursor-pointer items-center gap-1 rounded-lg border border-white/15 px-2 py-1 text-xs text-slate-300 hover:bg-white/10">
            <Upload className="h-3 w-3" />
            Import
            <input
              type="file"
              accept=".json,.kab3d.json"
              onChange={handleImport}
              className="hidden"
            />
          </label>
        </div>

        <a
          href="/api/skill"
          target="_blank"
          rel="noreferrer"
          className="flex items-center gap-1 text-[11px] text-gold-400 hover:text-gold-300 hover:underline"
          title="View the full Kab3D DSL Skill Specification (SKILL.md)"
        >
          <BookOpen className="h-3 w-3" />
          SKILL.md
        </a>
      </div>

      {/* Validation Status */}
      {errors.length > 0 && (
        <div className="max-h-28 overflow-y-auto border-b border-red-500/30 bg-red-950/60 px-3 py-2 text-[11px] text-red-200">
          <div className="mb-1 flex items-center gap-1.5 font-semibold text-red-300">
            <AlertTriangle className="h-3.5 w-3.5" />
            {errors.length} DSL validation issue{errors.length > 1 ? "s" : ""}
          </div>
          {errors.slice(0, 6).map((err, i) => (
            <div key={i} className="font-mono text-[10px]">
              {err.path}: {err.message}
            </div>
          ))}
        </div>
      )}

      {/* Code Textarea */}
      <textarea
        value={text}
        onChange={(e) => handleChange(e.target.value)}
        spellCheck={false}
        className="flex-1 resize-none bg-obsidian-950 p-3 font-mono text-[11px] leading-relaxed text-slate-200 focus:outline-none"
      />
    </div>
  );
}
