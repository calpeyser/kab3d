import { NextRequest, NextResponse } from "next/server";
import { deleteStructure, loadStructure } from "@/lib/storage";

export const dynamic = "force-dynamic";

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const found = await loadStructure(id);
    if (!found) {
      return NextResponse.json({ error: "Structure not found" }, { status: 404 });
    }
    return NextResponse.json(found);
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to load structure" },
      { status: 500 }
    );
  }
}

export async function DELETE(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const deleted = await deleteStructure(id);
    if (!deleted) {
      return NextResponse.json(
        { error: "Saved structure not found (built-in presets cannot be deleted)" },
        { status: 404 }
      );
    }
    return NextResponse.json({ ok: true, id });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to delete structure" },
      { status: 500 }
    );
  }
}
