import React from "react";
import Kab3DStudio from "@/components/Kab3DStudio";
import { PRESET_ATZILUT_PARTZUFIM } from "@/lib/dsl";
import { listStructures, loadStructure } from "@/lib/storage";

export const dynamic = "force-dynamic";

export default async function HomePage({
  searchParams,
}: {
  searchParams: Promise<{ structure?: string }>;
}) {
  const params = await searchParams;
  const requestedId = params.structure || PRESET_ATZILUT_PARTZUFIM.metadata.id;

  const [{ storageMode, items }, loaded] = await Promise.all([
    listStructures(),
    loadStructure(requestedId),
  ]);

  const initialDoc = loaded?.doc ?? PRESET_ATZILUT_PARTZUFIM;

  return (
    <Kab3DStudio
      initialDoc={initialDoc}
      initialStructures={items}
      initialStorageMode={storageMode}
    />
  );
}
