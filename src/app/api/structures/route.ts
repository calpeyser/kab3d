import { NextRequest, NextResponse } from "next/server";
import { parseKab3D } from "@/lib/dsl";
import { listStructures, saveStructure } from "@/lib/storage";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const result = await listStructures();
    return NextResponse.json(result);
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to list structures" },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const rawDoc = body?.document ?? body;
    const parsed = parseKab3D(rawDoc);

    if (!parsed.ok) {
      return NextResponse.json(
        { error: "DSL validation failed", errors: parsed.errors },
        { status: 400 }
      );
    }

    const saved = await saveStructure(parsed.doc);
    return NextResponse.json({
      id: saved.id,
      url: saved.url,
      storageMode: saved.storageMode,
      metadata: parsed.doc.metadata,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to save structure" },
      { status: 500 }
    );
  }
}
