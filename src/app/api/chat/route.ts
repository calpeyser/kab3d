import { NextRequest, NextResponse } from "next/server";
import {
  applyKab3DOperations,
  ChatMutationPayloadSchema,
  Kab3DDocument,
  parseKab3D,
  serializeKab3D,
} from "@/lib/dsl";
import { loadKab3DSkill } from "@/lib/skill";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

interface ChatHistoryMessage {
  role: "user" | "assistant";
  content: string;
}

interface GrokMessage {
  role: "system" | "user" | "assistant";
  content: string;
}

async function callGrok(messages: GrokMessage[]): Promise<string> {
  const apiKey = process.env.XAI_API_KEY;
  if (!apiKey) {
    throw new Error("XAI_API_KEY is not configured on the server");
  }

  const model = process.env.XAI_MODEL || "grok-3";
  const res = await fetch("https://api.x.ai/v1/chat/completions", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify({
      model,
      temperature: 0.35,
      response_format: { type: "json_object" },
      messages,
    }),
  });

  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`xAI Grok API error (${res.status}): ${errText}`);
  }

  const data = (await res.json()) as {
    choices?: { message?: { content?: string } }[];
  };
  const content = data.choices?.[0]?.message?.content;
  if (!content) {
    throw new Error("Grok returned an empty response");
  }
  return content;
}

function extractJsonObject(raw: string): unknown {
  const trimmed = raw.trim();
  const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidate = fenced ? fenced[1].trim() : trimmed;
  return JSON.parse(candidate);
}

function evaluatePayload(
  rawText: string,
  currentDoc: Kab3DDocument
):
  | {
      ok: true;
      explanation: string;
      doc: Kab3DDocument;
      appliedSummary: string[];
      operationsCount: number;
      suggestedFollowups: string[];
    }
  | { ok: false; errorDetail: string } {
  let obj: unknown;
  try {
    obj = extractJsonObject(rawText);
  } catch (err) {
    return {
      ok: false,
      errorDetail: `Response was not valid JSON: ${err instanceof Error ? err.message : String(err)}`,
    };
  }

  const payloadParsed = ChatMutationPayloadSchema.safeParse(obj);
  if (!payloadParsed.success) {
    const errs = payloadParsed.error.issues
      .map((i) => `${i.path.join(".")}: ${i.message}`)
      .join("; ");
    return { ok: false, errorDetail: `Schema validation error: ${errs}` };
  }

  const payload = payloadParsed.data;

  if (payload.replaceDocument) {
    const validated = parseKab3D(payload.replaceDocument);
    if (!validated.ok) {
      const errs = validated.errors.map((e) => `${e.path}: ${e.message}`).join("; ");
      return { ok: false, errorDetail: `replaceDocument failed integrity check: ${errs}` };
    }
    return {
      ok: true,
      explanation: payload.explanation,
      doc: validated.doc,
      appliedSummary: ["Replaced entire 3D Kabbalistic structure"],
      operationsCount: 1,
      suggestedFollowups: payload.suggestedFollowups ?? [],
    };
  }

  const ops = payload.operations ?? [];
  if (ops.length === 0) {
    return {
      ok: true,
      explanation: payload.explanation,
      doc: currentDoc,
      appliedSummary: [],
      operationsCount: 0,
      suggestedFollowups: payload.suggestedFollowups ?? [],
    };
  }

  const applied = applyKab3DOperations(currentDoc, ops);
  if (!applied.ok) {
    const errs = applied.errors.map((e) => `${e.path}: ${e.message}`).join("; ");
    return { ok: false, errorDetail: `Operation application failed: ${errs}` };
  }

  return {
    ok: true,
    explanation: payload.explanation,
    doc: applied.doc,
    appliedSummary: applied.summary,
    operationsCount: applied.appliedCount,
    suggestedFollowups: payload.suggestedFollowups ?? [],
  };
}

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as {
      message?: string;
      history?: ChatHistoryMessage[];
      document?: unknown;
    };

    if (!body.message || typeof body.message !== "string") {
      return NextResponse.json({ error: "Missing message" }, { status: 400 });
    }

    const docParsed = parseKab3D(body.document);
    if (!docParsed.ok) {
      return NextResponse.json(
        { error: "Invalid current document", errors: docParsed.errors },
        { status: 400 }
      );
    }

    const currentDoc = docParsed.doc;
    const skillText = loadKab3DSkill();
    const serializedCurrent = serializeKab3D(currentDoc);

    const systemPrompt = `${skillText}

---
## LIVE WORKSPACE CONTEXT

Below is the exact serialized \`kab3d/v1\` document currently rendered in the user's 3D Three.js viewport.
Modify it cleanly using \`operations\` (or \`replaceDocument\` only if doing a complete ground-up redesign).
Remember: return ONLY a valid JSON object matching \`{ explanation, operations, suggestedFollowups }\`.

\`\`\`json
${serializedCurrent}
\`\`\``;

    const historySlice = (body.history ?? []).slice(-8).map((m) => ({
      role: m.role,
      content: m.content,
    }));

    const messages: GrokMessage[] = [
      { role: "system", content: systemPrompt },
      ...historySlice,
      { role: "user", content: body.message },
    ];

    const firstRaw = await callGrok(messages);
    const firstEval = evaluatePayload(firstRaw, currentDoc);

    if (firstEval.ok) {
      return NextResponse.json(firstEval);
    }

    // Single automatic repair turn if Grok produced a validation/integrity issue
    const repairMessages: GrokMessage[] = [
      ...messages,
      { role: "assistant", content: firstRaw },
      {
        role: "user",
        content: `Your JSON failed Kab3D DSL validation with the following error:\n${firstEval.errorDetail}\n\nPlease fix the JSON and return ONLY the corrected valid JSON object.`,
      },
    ];

    const secondRaw = await callGrok(repairMessages);
    const secondEval = evaluatePayload(secondRaw, currentDoc);

    if (secondEval.ok) {
      return NextResponse.json(secondEval);
    }

    return NextResponse.json(
      {
        error: "AI response failed DSL validation after self-repair",
        details: secondEval.errorDetail,
      },
      { status: 422 }
    );
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Chat request failed" },
      { status: 500 }
    );
  }
}
