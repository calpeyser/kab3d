"use client";

import React, { useEffect, useRef, useState } from "react";
import { Send, Sparkles, Loader2, CheckCircle2, AlertCircle } from "lucide-react";
import type { Kab3DDocument } from "@/lib/dsl";

export interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  appliedSummary?: string[];
  suggestedFollowups?: string[];
  isError?: boolean;
}

interface ChatPanelProps {
  doc: Kab3DDocument;
  externalPrompt: string | null;
  onConsumeExternalPrompt: () => void;
  onApplyDocument: (nextDoc: Kab3DDocument, reason: string) => void;
}

const STARTER_PROMPTS = [
  "Expand this into the full 10 Sephirot with Keter, Chochmah, Binah, and translucent Da'at above Chesed and Gevurah.",
  "Highlight the Lightning Flash (Kav HaMiddah) descending from Chesed through Malchut in luminous gold.",
  "Add the 7 Sefirat HaOmer sub-sephirot orbiting around Tiferet.",
  "Rearrange the Seven Sephirot into concentric 3D Igulim rings centered around Malchut.",
];

export default function ChatPanel({
  doc,
  externalPrompt,
  onConsumeExternalPrompt,
  onApplyDocument,
}: ChatPanelProps) {
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      id: "welcome",
      role: "assistant",
      content:
        "Shalom. I am the Kab3D AI Scholar, powered by Grok and guided by the Kab3D DSL skill specification. Ask me to modify, expand, re-arrange, or annotate this 3D Kabbalistic structure—every change is validated against the DSL and rendered live in Three.js.",
      suggestedFollowups: STARTER_PROMPTS.slice(0, 3),
    },
  ]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    scrollRef.current?.scrollTo({
      top: scrollRef.current.scrollHeight,
      behavior: "smooth",
    });
  }, [messages, loading]);

  const sendMessage = async (text: string) => {
    const trimmed = text.trim();
    if (!trimmed || loading) return;

    const userMsg: ChatMessage = {
      id: `u-${Date.now()}`,
      role: "user",
      content: trimmed,
    };
    setMessages((prev) => [...prev, userMsg]);
    setInput("");
    setLoading(true);

    try {
      const history = messages
        .filter((m) => m.id !== "welcome" && !m.isError)
        .map((m) => ({ role: m.role, content: m.content }));

      const res = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          message: trimmed,
          history,
          document: doc,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.details || data.error || "Failed to reach Grok scholar");
      }

      if (data.operationsCount > 0 && data.doc) {
        onApplyDocument(data.doc as Kab3DDocument, trimmed);
      }

      setMessages((prev) => [
        ...prev,
        {
          id: `a-${Date.now()}`,
          role: "assistant",
          content: data.explanation || "Updated the 3D structure.",
          appliedSummary: data.appliedSummary,
          suggestedFollowups: data.suggestedFollowups,
        },
      ]);
    } catch (err) {
      setMessages((prev) => [
        ...prev,
        {
          id: `err-${Date.now()}`,
          role: "assistant",
          content:
            err instanceof Error
              ? err.message
              : "An unexpected error occurred communicating with Grok.",
          isError: true,
        },
      ]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (externalPrompt) {
      void sendMessage(externalPrompt);
      onConsumeExternalPrompt();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [externalPrompt]);

  return (
    <div className="flex h-full flex-col">
      {/* Messages */}
      <div ref={scrollRef} className="flex-1 space-y-3 overflow-y-auto p-4">
        {messages.map((msg) => (
          <div
            key={msg.id}
            className={`flex flex-col ${
              msg.role === "user" ? "items-end" : "items-start"
            }`}
          >
            <div
              className={`max-w-[92%] rounded-xl px-3.5 py-2.5 text-xs leading-relaxed ${
                msg.role === "user"
                  ? "bg-gold-500/20 text-gold-100 border border-gold-500/35"
                  : msg.isError
                  ? "bg-red-950/60 text-red-200 border border-red-500/40"
                  : "bg-obsidian-800/80 text-slate-200 border border-white/10"
              }`}
            >
              {msg.isError && (
                <div className="mb-1 flex items-center gap-1.5 font-semibold text-red-300">
                  <AlertCircle className="h-3.5 w-3.5" />
                  Error
                </div>
              )}
              <div className="whitespace-pre-wrap">{msg.content}</div>

              {msg.appliedSummary && msg.appliedSummary.length > 0 && (
                <div className="mt-2.5 space-y-1 border-t border-white/10 pt-2">
                  <div className="flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wider text-emerald-400">
                    <CheckCircle2 className="h-3 w-3" />
                    Applied to 3D Scene ({msg.appliedSummary.length})
                  </div>
                  <ul className="space-y-0.5 text-[11px] text-slate-300">
                    {msg.appliedSummary.slice(0, 8).map((item, idx) => (
                      <li key={idx} className="truncate">
                        • {item}
                      </li>
                    ))}
                    {msg.appliedSummary.length > 8 && (
                      <li className="text-slate-400">
                        + {msg.appliedSummary.length - 8} more operations
                      </li>
                    )}
                  </ul>
                </div>
              )}
            </div>

            {msg.suggestedFollowups && msg.suggestedFollowups.length > 0 && (
              <div className="mt-2 flex flex-wrap gap-1.5">
                {msg.suggestedFollowups.map((prompt, i) => (
                  <button
                    key={i}
                    type="button"
                    disabled={loading}
                    onClick={() => sendMessage(prompt)}
                    className="rounded-lg border border-gold-500/25 bg-obsidian-900/80 px-2.5 py-1 text-left text-[11px] text-gold-300/90 transition hover:border-gold-400/60 hover:bg-gold-500/10 disabled:opacity-40"
                  >
                    {prompt}
                  </button>
                ))}
              </div>
            )}
          </div>
        ))}

        {loading && (
          <div className="flex items-center gap-2 rounded-xl border border-gold-500/25 bg-obsidian-800/70 px-3.5 py-2.5 text-xs text-gold-300">
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
            Grok is contemplating and compiling DSL operations…
          </div>
        )}
      </div>

      {/* Input */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void sendMessage(input);
        }}
        className="border-t border-white/10 bg-obsidian-950/80 p-3"
      >
        <div className="relative flex items-end gap-2">
          <textarea
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault();
                void sendMessage(input);
              }
            }}
            rows={2}
            placeholder="Describe a Kabbalistic modification, addition, or layout…"
            className="w-full resize-none rounded-xl border border-white/15 bg-obsidian-900 px-3 py-2 text-xs text-slate-100 placeholder:text-slate-500 focus:border-gold-400/60 focus:outline-none"
          />
          <button
            type="submit"
            disabled={loading || !input.trim()}
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gold-500 text-obsidian-950 transition hover:bg-gold-400 disabled:opacity-40"
            title="Send to Grok Scholar"
          >
            {loading ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Send className="h-4 w-4" />
            )}
          </button>
        </div>
        <div className="mt-1.5 flex items-center justify-between text-[10px] text-slate-500">
          <span className="flex items-center gap-1">
            <Sparkles className="h-3 w-3 text-gold-500" />
            Powered by xAI Grok + Kab3D DSL Skill
          </span>
          <span>Enter to send • Shift+Enter newline</span>
        </div>
      </form>
    </div>
  );
}
