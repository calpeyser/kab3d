# Kab3D — 3D Kabbalistic Architecture DSL & AI Studio

An interactive 3D web framework for modeling, visualizing, serializing, and collaboratively evolving Kabbalistic structures—starting with the **Seven Sephirot of Construction (*Sheva Sephirot HaBinyan*)**, the full **Tree of Life (*Etz Chaim*)**, and the **Four Worlds (*ABYA*)**.

## Features

1. **Canonical Serialized 3D DSL (`kab3d/v1`)** — Strongly-typed Zod schema (`src/lib/dsl/schema.ts`), deterministic serializer & referential integrity validator (`src/lib/dsl/serializer.ts`), and an incremental mutation engine (`applyKab3DOperations`).
2. **Interactive Three.js 3D Renderer** — Real-time WebGL visualization with Unreal Bloom, orbiting rings, curved & helical channels (*Tzinorot*), animated directional light-flow particles, Three Pillars (*Kavim*), World Planes (*Olamot*), Triad/Partzuf hulls, smooth camera presets, and crisp 3D-projected Hebrew & English labels.
3. **Vercel Blob Persistence** — Save, load, fork, and share serialized `.kab3d.json` structures directly in Vercel Blob (`/api/structures`, `/api/structures/[id]`).
4. **Extensive AI Skill Specification** — Authoritative model skill at [`skills/kab3d-dsl/SKILL.md`](skills/kab3d-dsl/SKILL.md) (also served at `/api/skill`) detailing the 3D coordinate system, schema, Kabbalistic correspondences, and mutation protocol.
5. **Embedded Grok AI Scholar Chatbot** — Powered by xAI Grok (`/api/chat`) using `skills/kab3d-dsl/SKILL.md` + the live serialized DSL context, with automatic server-side validation and self-repair so experts can reshape and annotate structures conversationally.

## Local Development

```bash
npm install
cp .env.example .env.local
# Populate XAI_API_KEY (and optionally BLOB_READ_WRITE_TOKEN)
npm run dev
```
