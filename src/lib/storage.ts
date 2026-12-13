import { put, list, del } from "@vercel/blob";
import fs from "node:fs";
import path from "node:path";
import {
  BUILTIN_PRESETS,
  getPresetById,
  Kab3DDocument,
  parseKab3D,
  serializeKab3D,
} from "./dsl";

const BLOB_PREFIX = "kab3d/structures/";
const LOCAL_DIR = path.join(process.cwd(), ".kab3d-local");

export interface StoredStructureSummary {
  id: string;
  title: string;
  subtitle: string;
  tradition: string;
  updatedAt: string;
  source: "vercel-blob" | "local" | "preset";
  url?: string;
}

export function hasBlobToken(): boolean {
  return Boolean(process.env.BLOB_READ_WRITE_TOKEN);
}

function blobPathForId(id: string): string {
  return `${BLOB_PREFIX}${id}.kab3d.json`;
}

function localPathForId(id: string): string {
  return path.join(LOCAL_DIR, `${id}.kab3d.json`);
}

export async function listStructures(): Promise<{
  storageMode: "vercel-blob" | "local-fallback";
  items: StoredStructureSummary[];
}> {
  const byId = new Map<string, StoredStructureSummary>();

  // Seed with built-in canonical presets first
  for (const preset of BUILTIN_PRESETS) {
    byId.set(preset.metadata.id, {
      id: preset.metadata.id,
      title: preset.metadata.title,
      subtitle: preset.metadata.subtitle,
      tradition: preset.metadata.tradition,
      updatedAt: preset.metadata.updatedAt,
      source: "preset",
    });
  }

  if (hasBlobToken()) {
    const { blobs } = await list({ prefix: BLOB_PREFIX, limit: 100 });
    await Promise.all(
      blobs.map(async (blob) => {
        const match = blob.pathname.match(/kab3d\/structures\/([^/]+)\.kab3d\.json$/);
        if (!match) return;
        const id = match[1];
        try {
          const res = await fetch(blob.url, { cache: "no-store" });
          if (!res.ok) return;
          const text = await res.text();
          const parsed = parseKab3D(text);
          if (parsed.ok) {
            byId.set(id, {
              id,
              title: parsed.doc.metadata.title,
              subtitle: parsed.doc.metadata.subtitle,
              tradition: parsed.doc.metadata.tradition,
              updatedAt: parsed.doc.metadata.updatedAt,
              source: "vercel-blob",
              url: blob.url,
            });
          }
        } catch {
          // Skip unreadable blob entry
        }
      })
    );
    return {
      storageMode: "vercel-blob",
      items: Array.from(byId.values()).sort((a, b) =>
        b.updatedAt.localeCompare(a.updatedAt)
      ),
    };
  }

  // Local filesystem fallback for offline dev without BLOB_READ_WRITE_TOKEN
  if (fs.existsSync(LOCAL_DIR)) {
    for (const file of fs.readdirSync(LOCAL_DIR)) {
      if (!file.endsWith(".kab3d.json")) continue;
      const id = file.replace(/\.kab3d\.json$/, "");
      try {
        const text = fs.readFileSync(path.join(LOCAL_DIR, file), "utf-8");
        const parsed = parseKab3D(text);
        if (parsed.ok) {
          byId.set(id, {
            id,
            title: parsed.doc.metadata.title,
            subtitle: parsed.doc.metadata.subtitle,
            tradition: parsed.doc.metadata.tradition,
            updatedAt: parsed.doc.metadata.updatedAt,
            source: "local",
          });
        }
      } catch {
        // Skip invalid local file
      }
    }
  }

  return {
    storageMode: "local-fallback",
    items: Array.from(byId.values()).sort((a, b) =>
      b.updatedAt.localeCompare(a.updatedAt)
    ),
  };
}

export async function loadStructure(id: string): Promise<{
  doc: Kab3DDocument;
  source: "vercel-blob" | "local" | "preset";
  url?: string;
} | null> {
  if (hasBlobToken()) {
    const pathname = blobPathForId(id);
    const { blobs } = await list({ prefix: pathname, limit: 5 });
    const exact = blobs.find((b) => b.pathname === pathname);
    if (exact) {
      const res = await fetch(exact.url, { cache: "no-store" });
      if (res.ok) {
        const parsed = parseKab3D(await res.text());
        if (parsed.ok) {
          return { doc: parsed.doc, source: "vercel-blob", url: exact.url };
        }
      }
    }
  } else {
    const file = localPathForId(id);
    if (fs.existsSync(file)) {
      const parsed = parseKab3D(fs.readFileSync(file, "utf-8"));
      if (parsed.ok) {
        return { doc: parsed.doc, source: "local" };
      }
    }
  }

  const preset = getPresetById(id);
  if (preset) {
    return { doc: preset, source: "preset" };
  }

  return null;
}

export async function saveStructure(doc: Kab3DDocument): Promise<{
  id: string;
  url?: string;
  storageMode: "vercel-blob" | "local-fallback";
  serialized: string;
}> {
  const stamped: Kab3DDocument = {
    ...doc,
    metadata: {
      ...doc.metadata,
      updatedAt: new Date().toISOString(),
    },
  };
  const serialized = serializeKab3D(stamped);
  const id = stamped.metadata.id;

  if (hasBlobToken()) {
    const blob = await put(blobPathForId(id), serialized, {
      access: "public",
      addRandomSuffix: false,
      allowOverwrite: true,
      contentType: "application/json",
    });
    return {
      id,
      url: blob.url,
      storageMode: "vercel-blob",
      serialized,
    };
  }

  fs.mkdirSync(LOCAL_DIR, { recursive: true });
  fs.writeFileSync(localPathForId(id), serialized, "utf-8");
  return {
    id,
    storageMode: "local-fallback",
    serialized,
  };
}

export async function deleteStructure(id: string): Promise<boolean> {
  if (hasBlobToken()) {
    const pathname = blobPathForId(id);
    const { blobs } = await list({ prefix: pathname, limit: 5 });
    const exact = blobs.find((b) => b.pathname === pathname);
    if (!exact) return false;
    await del(exact.url);
    return true;
  }

  const file = localPathForId(id);
  if (fs.existsSync(file)) {
    fs.unlinkSync(file);
    return true;
  }
  return false;
}
