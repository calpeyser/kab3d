import {
  Kab3DDocument,
  Kab3DDocumentSchema,
  Kab3DEdge,
  Kab3DNode,
  Kab3DOperation,
  Kab3DOperationSchema,
  Kab3DPartzuf,
  SefirahRole,
} from "./schema";
import { z } from "zod";

export interface ValidationIssue {
  path: string;
  message: string;
}

export type ParseResult =
  | { ok: true; doc: Kab3DDocument }
  | { ok: false; errors: ValidationIssue[] };

export type ApplyResult =
  | { ok: true; doc: Kab3DDocument; appliedCount: number; summary: string[] }
  | { ok: false; errors: ValidationIssue[] };

interface SefirahTemplate {
  role: SefirahRole;
  index: number;
  name: string;
  hebrew: string;
  meaning: string;
  offset: [number, number, number];
  pillar: "right" | "center" | "left";
  color: string;
  emissive: string;
  geometry: Kab3DNode["geometry"];
  anatomical: string;
}

export const TEN_SEPHIROT_TEMPLATE: SefirahTemplate[] = [
  {
    role: "keter",
    index: 1,
    name: "Keter",
    hebrew: "כתר",
    meaning: "Crown / Supernal Will",
    offset: [0, 2.0, 0.12],
    pillar: "center",
    color: "#e5e0d5",
    emissive: "#57534a",
    geometry: "ringed_sphere",
    anatomical: "Gulgalta (Crown of Head)",
  },
  {
    role: "chochmah",
    index: 2,
    name: "Chochmah",
    hebrew: "חכמה",
    meaning: "Wisdom",
    offset: [0.95, 1.4, -0.08],
    pillar: "right",
    color: "#9ca3af",
    emissive: "#374151",
    geometry: "sphere",
    anatomical: "Right Brain (Mocha)",
  },
  {
    role: "binah",
    index: 3,
    name: "Binah",
    hebrew: "בינה",
    meaning: "Understanding",
    offset: [-0.95, 1.4, -0.08],
    pillar: "left",
    color: "#525b88",
    emissive: "#1f243b",
    geometry: "icosahedron",
    anatomical: "Left Brain (Mocha)",
  },
  {
    role: "chesed",
    index: 4,
    name: "Chesed",
    hebrew: "חסד",
    meaning: "Loving-kindness",
    offset: [0.95, 0.6, -0.1],
    pillar: "right",
    color: "#5b7fa6",
    emissive: "#233952",
    geometry: "sphere",
    anatomical: "Right Arm",
  },
  {
    role: "gevurah",
    index: 5,
    name: "Gevurah",
    hebrew: "גבורה",
    meaning: "Strength / Restraint",
    offset: [-0.95, 0.6, -0.1],
    pillar: "left",
    color: "#a6443e",
    emissive: "#4a1b18",
    geometry: "octahedron",
    anatomical: "Left Arm",
  },
  {
    role: "tiferet",
    index: 6,
    name: "Tiferet",
    hebrew: "תפארת",
    meaning: "Beauty / Harmony (Chazeh)",
    offset: [0, 0.0, 0.22],
    pillar: "center",
    color: "#c9a24b",
    emissive: "#5c4518",
    geometry: "ringed_sphere",
    anatomical: "Torso / Chazeh (Chest)",
  },
  {
    role: "netzach",
    index: 7,
    name: "Netzach",
    hebrew: "נצח",
    meaning: "Endurance",
    offset: [0.95, -0.8, -0.08],
    pillar: "right",
    color: "#4b856b",
    emissive: "#1c382c",
    geometry: "sphere",
    anatomical: "Right Leg / Thigh",
  },
  {
    role: "hod",
    index: 8,
    name: "Hod",
    hebrew: "הוד",
    meaning: "Splendor",
    offset: [-0.95, -0.8, -0.08],
    pillar: "left",
    color: "#b87642",
    emissive: "#4f2f16",
    geometry: "icosahedron",
    anatomical: "Left Leg / Thigh",
  },
  {
    role: "yesod",
    index: 9,
    name: "Yesod",
    hebrew: "יסוד",
    meaning: "Foundation / Conduit",
    offset: [0, -1.4, 0.18],
    pillar: "center",
    color: "#7d5f94",
    emissive: "#352542",
    geometry: "dodecahedron",
    anatomical: "Brit / Foundation",
  },
  {
    role: "malchut",
    index: 10,
    name: "Malchut",
    hebrew: "מלכות",
    meaning: "Sovereignty / Vessel",
    offset: [0, -2.0, 0.0],
    pillar: "center",
    color: "#4d7c8a",
    emissive: "#1c333b",
    geometry: "sphere",
    anatomical: "Atarah / Feet / Mouth",
  },
];

const INTERNAL_TREE_PAIRS: [SefirahRole, SefirahRole][] = [
  ["keter", "chochmah"],
  ["keter", "binah"],
  ["chochmah", "binah"],
  ["chochmah", "chesed"],
  ["binah", "gevurah"],
  ["chesed", "gevurah"],
  ["chesed", "tiferet"],
  ["gevurah", "tiferet"],
  ["chesed", "netzach"],
  ["gevurah", "hod"],
  ["tiferet", "netzach"],
  ["tiferet", "hod"],
  ["tiferet", "yesod"],
  ["netzach", "hod"],
  ["netzach", "yesod"],
  ["hod", "yesod"],
  ["yesod", "malchut"],
];

/**
 * Helper to generate a complete 10-Sephirot sub-tree inside a Partzuf.
 * When `partzuf.shellRadius` is set (and envelope != "box"), the 10 Sephirot
 * distribute smoothly along the Partzuf's concentric garment shell (Hitlabshut).
 */
export function buildPartzufTenSephirot(
  partzuf: Kab3DPartzuf,
  opts?: {
    scale?: number;
    includeDaat?: boolean;
    colorTint?: string;
    aspect?: Kab3DNode["aspect"];
  }
): { nodes: Kab3DNode[]; edges: Kab3DEdge[] } {
  const s = opts?.scale ?? 1.0;
  const aspect =
    opts?.aspect ??
    (partzuf.orientation === "back"
      ? "achor"
      : partzuf.orientation === "front"
      ? "panim"
      : "neutral");

  const useConcentric =
    typeof partzuf.shellRadius === "number" && partzuf.envelope !== "box";
  const shellR = partzuf.shellRadius ?? 1.5;
  const shellH = partzuf.shellHeight ?? 4.4 * s;
  const azRad = ((partzuf.azimuthDeg ?? 0) * Math.PI) / 180;
  // Angular pillar spread shrinks smoothly as radius increases so arc width stays balanced
  const pillarAngleSpread = Math.min(0.55, Math.max(0.22, 1.15 / Math.max(shellR, 1.0)));

  const computePos = (
    offset: [number, number, number],
    pillar: "right" | "center" | "left"
  ): [number, number, number] => {
    if (!useConcentric) {
      return [
        Number((partzuf.origin[0] + offset[0] * s).toFixed(3)),
        Number((partzuf.origin[1] + offset[1] * s).toFixed(3)),
        Number((partzuf.origin[2] + offset[2] * s).toFixed(3)),
      ];
    }

    // Map template Y (-2..+2) linearly into exact [origin.y - shellH/2 .. origin.y + shellH/2]
    // so horizontal Hitlabshut alignments between inner and outer Partzufim land at exact ΔY = 0.
    const yNorm = offset[1] / 2.0; // -1..+1
    const y = partzuf.origin[1] + yNorm * (shellH / 2.0);

    // Innermost core (Atik Yomin, small radius) sits tightly around the central axis
    if (shellR <= 1.15) {
      return [
        Number((partzuf.origin[0] + offset[0] * 0.48).toFixed(3)),
        Number(y.toFixed(3)),
        Number((partzuf.origin[2] + offset[2] * 0.45).toFixed(3)),
      ];
    }

    const angle =
      pillar === "right"
        ? azRad + pillarAngleSpread
        : pillar === "left"
        ? azRad - pillarAngleSpread
        : azRad;
    // Slight radial protrusion for Center Pillar (Tiferet / Yesod)
    const r = shellR + (pillar === "center" ? 0.08 : 0);
    const x = partzuf.origin[0] + Math.sin(angle) * r;
    const z = partzuf.origin[2] + Math.cos(angle) * r;
    return [Number(x.toFixed(3)), Number(y.toFixed(3)), Number(z.toFixed(3))];
  };

  const nodeRadius = useConcentric
    ? Number((0.23 * Math.max(0.85, Math.min(1.15, s))).toFixed(3))
    : Number((0.24 * Math.max(0.7, Math.min(1.4, s))).toFixed(3));

  const nodes: Kab3DNode[] = TEN_SEPHIROT_TEMPLATE.map((t) => ({
    id: `${partzuf.id}-${t.role}`,
    name: `${t.name}`,
    hebrew: t.hebrew,
    meaning: `${t.meaning} of ${partzuf.name}`,
    kind: "sephirah",
    partzufId: partzuf.id,
    sefirahRole: t.role,
    aspect,
    position: computePos(t.offset, t.pillar),
    radius: nodeRadius,
    geometry: t.geometry,
    color: opts?.colorTint ?? t.color,
    emissive: t.emissive,
    emissiveIntensity: 0.2,
    opacity: 0.96,
    wireframe: false,
    pillar: t.pillar,
    orbitals: [],
    attributes: {
      sefirahIndex: t.index,
      anatomicalLevel: t.anatomical,
      summary: `${t.name} (${t.hebrew}) within Partzuf ${partzuf.name}${
        partzuf.persona ? ` (${partzuf.persona})` : ""
      }.`,
    },
  }));

  if (opts?.includeDaat) {
    nodes.push({
      id: `${partzuf.id}-daat`,
      name: "Da'at",
      hebrew: "דעת",
      meaning: `Knowledge of ${partzuf.name}`,
      kind: "daat",
      partzufId: partzuf.id,
      sefirahRole: "daat",
      aspect,
      position: computePos([0, 1.05, 0.22], "center"),
      radius: Number((nodeRadius * 0.88).toFixed(3)),
      geometry: "crystal",
      color: "#9c94b8",
      emissive: "#3e3952",
      emissiveIntensity: 0.22,
      opacity: 0.65,
      wireframe: true,
      pillar: "center",
      orbitals: [],
      attributes: {
        sefirahIndex: 0,
        anatomicalLevel: "Neck / Da'at Bridge",
        summary: `Hidden unifying Da'at within ${partzuf.name}.`,
      },
    });
  }

  const edges: Kab3DEdge[] = INTERNAL_TREE_PAIRS.map(([fromRole, toRole]) => ({
    id: `${partzuf.id}-${fromRole}-${toRole}`,
    from: `${partzuf.id}-${fromRole}`,
    to: `${partzuf.id}-${toRole}`,
    fromPartzuf: partzuf.id,
    toPartzuf: partzuf.id,
    scope: "intra_partzuf",
    label: `${fromRole} → ${toRole}`,
    hebrewLetter: "",
    letterName: "",
    letterType: "channel",
    kind: "path",
    direction: "forward",
    curve: "straight",
    curveOffset: [0, 0, 0],
    color: partzuf.color,
    radius: Number((0.016 * Math.max(0.8, Math.min(1.2, s))).toFixed(3)),
    opacity: 0.42,
    dashed: false,
    flowSpeed: 0.35,
    description: `Internal channel from ${fromRole} to ${toRole} inside ${partzuf.name}.`,
  }));

  return { nodes, edges };
}

/**
 * Check referential integrity and uniqueness constraints beyond Zod types.
 */
export function validateReferentialIntegrity(
  doc: Kab3DDocument
): ValidationIssue[] {
  const issues: ValidationIssue[] = [];

  const checkUnique = (items: { id: string }[], label: string) => {
    const seen = new Set<string>();
    for (const item of items) {
      if (seen.has(item.id)) {
        issues.push({
          path: label,
          message: `Duplicate ${label} id: "${item.id}"`,
        });
      }
      seen.add(item.id);
    }
    return seen;
  };

  const partzufIds = checkUnique(doc.partzufim, "partzufim");
  const nodeIds = checkUnique(doc.nodes, "nodes");
  checkUnique(doc.edges, "edges");
  const worldIds = checkUnique(doc.worlds, "worlds");
  checkUnique(doc.pillars, "pillars");
  const groupIds = checkUnique(doc.groups, "groups");
  checkUnique(doc.annotations, "annotations");
  checkUnique(doc.facets, "facets");
  checkUnique(doc.views, "views");

  for (const p of doc.partzufim) {
    if (p.enclothesIn && !partzufIds.has(p.enclothesIn)) {
      issues.push({
        path: `partzufim.${p.id}.enclothesIn`,
        message: `Partzuf "${p.id}" enclothesIn unknown partzuf "${p.enclothesIn}"`,
      });
    }
  }

  for (const edge of doc.edges) {
    if (!nodeIds.has(edge.from)) {
      issues.push({
        path: `edges.${edge.id}.from`,
        message: `Edge "${edge.id}" references missing source node "${edge.from}"`,
      });
    }
    if (!nodeIds.has(edge.to)) {
      issues.push({
        path: `edges.${edge.id}.to`,
        message: `Edge "${edge.id}" references missing target node "${edge.to}"`,
      });
    }
    if (edge.fromPartzuf && !partzufIds.has(edge.fromPartzuf)) {
      issues.push({
        path: `edges.${edge.id}.fromPartzuf`,
        message: `Edge "${edge.id}" references unknown fromPartzuf "${edge.fromPartzuf}"`,
      });
    }
    if (edge.toPartzuf && !partzufIds.has(edge.toPartzuf)) {
      issues.push({
        path: `edges.${edge.id}.toPartzuf`,
        message: `Edge "${edge.id}" references unknown toPartzuf "${edge.toPartzuf}"`,
      });
    }
  }

  for (const node of doc.nodes) {
    if (node.partzufId && !partzufIds.has(node.partzufId)) {
      issues.push({
        path: `nodes.${node.id}.partzufId`,
        message: `Node "${node.id}" references unknown partzuf "${node.partzufId}"`,
      });
    }
    if (node.world && !worldIds.has(node.world)) {
      issues.push({
        path: `nodes.${node.id}.world`,
        message: `Node "${node.id}" references unknown world "${node.world}"`,
      });
    }
    if (node.group && !groupIds.has(node.group)) {
      issues.push({
        path: `nodes.${node.id}.group`,
        message: `Node "${node.id}" references unknown group "${node.group}"`,
      });
    }
  }

  for (const group of doc.groups) {
    for (const nid of group.nodeIds) {
      if (!nodeIds.has(nid)) {
        issues.push({
          path: `groups.${group.id}.nodeIds`,
          message: `Group "${group.id}" references missing node "${nid}"`,
        });
      }
    }
  }

  for (const facet of doc.facets) {
    for (const pid of facet.highlightPartzufIds) {
      if (!partzufIds.has(pid)) {
        issues.push({
          path: `facets.${facet.id}.highlightPartzufIds`,
          message: `Facet "${facet.id}" references unknown partzuf "${pid}"`,
        });
      }
    }
    for (const nid of facet.highlightNodeIds) {
      if (!nodeIds.has(nid)) {
        issues.push({
          path: `facets.${facet.id}.highlightNodeIds`,
          message: `Facet "${facet.id}" references unknown node "${nid}"`,
        });
      }
    }
  }

  return issues;
}

/**
 * Parse and validate a serialized JSON string or raw object into a canonical Kab3DDocument.
 */
export function parseKab3D(input: string | unknown): ParseResult {
  let rawObj: unknown = input;
  if (typeof input === "string") {
    try {
      rawObj = JSON.parse(input);
    } catch (err) {
      return {
        ok: false,
        errors: [
          {
            path: "$",
            message: `Invalid JSON syntax: ${
              err instanceof Error ? err.message : String(err)
            }`,
          },
        ],
      };
    }
  }

  const parsed = Kab3DDocumentSchema.safeParse(rawObj);
  if (!parsed.success) {
    return {
      ok: false,
      errors: parsed.error.issues.map((i) => ({
        path: i.path.join(".") || "$",
        message: i.message,
      })),
    };
  }

  const refIssues = validateReferentialIntegrity(parsed.data);
  if (refIssues.length > 0) {
    return { ok: false, errors: refIssues };
  }

  return { ok: true, doc: parsed.data };
}

/**
 * Deterministically serialize a Kab3DDocument to canonical pretty-printed JSON.
 */
export function serializeKab3D(doc: Kab3DDocument): string {
  const canonical = Kab3DDocumentSchema.parse(doc);
  return JSON.stringify(canonical, null, 2) + "\n";
}

/**
 * Apply an ordered list of structured DSL operations immutably.
 */
export function applyKab3DOperations(
  current: Kab3DDocument,
  rawOps: unknown[]
): ApplyResult {
  const opsParsed = z.array(Kab3DOperationSchema).safeParse(rawOps);
  if (!opsParsed.success) {
    return {
      ok: false,
      errors: opsParsed.error.issues.map((i) => ({
        path: `operations.${i.path.join(".")}`,
        message: i.message,
      })),
    };
  }

  const ops: Kab3DOperation[] = opsParsed.data;
  const next: Kab3DDocument = structuredClone(current);
  const summary: string[] = [];

  for (const op of ops) {
    switch (op.op) {
      case "set_metadata": {
        next.metadata = { ...next.metadata, ...op.patch };
        summary.push(`Updated metadata (${Object.keys(op.patch).join(", ")})`);
        break;
      }
      case "update_scene": {
        next.scene = {
          ...next.scene,
          ...op.patch,
          initialCamera: op.patch.initialCamera
            ? { ...next.scene.initialCamera, ...op.patch.initialCamera }
            : next.scene.initialCamera,
        };
        summary.push(`Updated scene settings`);
        break;
      }
      case "add_partzuf": {
        const idx = next.partzufim.findIndex((p) => p.id === op.partzuf.id);
        if (idx >= 0) {
          next.partzufim[idx] = op.partzuf;
          summary.push(`Replaced Partzuf "${op.partzuf.name}"`);
        } else {
          next.partzufim.push(op.partzuf);
          summary.push(`Added Partzuf "${op.partzuf.name}" (${op.partzuf.id})`);
        }
        break;
      }
      case "update_partzuf": {
        const idx = next.partzufim.findIndex((p) => p.id === op.id);
        if (idx === -1) {
          return {
            ok: false,
            errors: [
              { path: `partzufim.${op.id}`, message: `Partzuf "${op.id}" not found` },
            ],
          };
        }
        next.partzufim[idx] = { ...next.partzufim[idx], ...op.patch };
        summary.push(`Updated Partzuf "${next.partzufim[idx].name}"`);
        break;
      }
      case "remove_partzuf": {
        next.partzufim = next.partzufim.filter((p) => p.id !== op.id);
        const removedNodeIds = new Set(
          next.nodes.filter((n) => n.partzufId === op.id).map((n) => n.id)
        );
        next.nodes = next.nodes.filter((n) => n.partzufId !== op.id);
        next.edges = next.edges.filter(
          (e) =>
            e.fromPartzuf !== op.id &&
            e.toPartzuf !== op.id &&
            !removedNodeIds.has(e.from) &&
            !removedNodeIds.has(e.to)
        );
        next.facets = next.facets.map((f) => ({
          ...f,
          highlightPartzufIds: f.highlightPartzufIds.filter((pid) => pid !== op.id),
          highlightNodeIds: f.highlightNodeIds.filter((nid) => !removedNodeIds.has(nid)),
        }));
        summary.push(`Removed Partzuf "${op.id}" and its internal Sephirot`);
        break;
      }
      case "translate_partzuf": {
        const idx = next.partzufim.findIndex((p) => p.id === op.id);
        if (idx === -1) {
          return {
            ok: false,
            errors: [
              { path: `partzufim.${op.id}`, message: `Partzuf "${op.id}" not found` },
            ],
          };
        }
        const p = next.partzufim[idx];
        next.partzufim[idx] = {
          ...p,
          origin: [
            Number((p.origin[0] + op.delta[0]).toFixed(3)),
            Number((p.origin[1] + op.delta[1]).toFixed(3)),
            Number((p.origin[2] + op.delta[2]).toFixed(3)),
          ],
        };
        next.nodes = next.nodes.map((n) =>
          n.partzufId === op.id
            ? {
                ...n,
                position: [
                  Number((n.position[0] + op.delta[0]).toFixed(3)),
                  Number((n.position[1] + op.delta[1]).toFixed(3)),
                  Number((n.position[2] + op.delta[2]).toFixed(3)),
                ],
              }
            : n
        );
        summary.push(`Translated Partzuf "${p.name}" by [${op.delta.join(", ")}]`);
        break;
      }
      case "populate_partzuf_sephirot": {
        const p = next.partzufim.find((item) => item.id === op.partzufId);
        if (!p) {
          return {
            ok: false,
            errors: [
              {
                path: `partzufim.${op.partzufId}`,
                message: `Partzuf "${op.partzufId}" not found`,
              },
            ],
          };
        }
        const generated = buildPartzufTenSephirot(p, {
          scale: op.scale,
          includeDaat: op.includeDaat,
          colorTint: op.colorTint,
        });
        for (const gn of generated.nodes) {
          const i = next.nodes.findIndex((n) => n.id === gn.id);
          if (i >= 0) next.nodes[i] = gn;
          else next.nodes.push(gn);
        }
        for (const ge of generated.edges) {
          const i = next.edges.findIndex((e) => e.id === ge.id);
          if (i >= 0) next.edges[i] = ge;
          else next.edges.push(ge);
        }
        summary.push(
          `Populated ${generated.nodes.length} Sephirot & ${generated.edges.length} internal paths inside "${p.name}"`
        );
        break;
      }
      case "add_node": {
        const existingIdx = next.nodes.findIndex((n) => n.id === op.node.id);
        if (existingIdx >= 0) {
          next.nodes[existingIdx] = op.node;
          summary.push(`Replaced node "${op.node.name}" (${op.node.id})`);
        } else {
          next.nodes.push(op.node);
          summary.push(`Added node "${op.node.name}" (${op.node.id})`);
        }
        break;
      }
      case "update_node": {
        const idx = next.nodes.findIndex((n) => n.id === op.id);
        if (idx === -1) {
          return {
            ok: false,
            errors: [{ path: `nodes.${op.id}`, message: `Node "${op.id}" not found` }],
          };
        }
        next.nodes[idx] = {
          ...next.nodes[idx],
          ...op.patch,
          attributes: op.patch.attributes
            ? { ...next.nodes[idx].attributes, ...op.patch.attributes }
            : next.nodes[idx].attributes,
        };
        summary.push(`Updated node "${next.nodes[idx].name}" (${op.id})`);
        break;
      }
      case "remove_node": {
        next.nodes = next.nodes.filter((n) => n.id !== op.id);
        next.edges = next.edges.filter((e) => e.from !== op.id && e.to !== op.id);
        next.groups = next.groups.map((g) => ({
          ...g,
          nodeIds: g.nodeIds.filter((nid) => nid !== op.id),
        }));
        next.facets = next.facets.map((f) => ({
          ...f,
          highlightNodeIds: f.highlightNodeIds.filter((nid) => nid !== op.id),
        }));
        summary.push(`Removed node "${op.id}" and its connected edges`);
        break;
      }
      case "add_edge": {
        const existingIdx = next.edges.findIndex((e) => e.id === op.edge.id);
        if (existingIdx >= 0) {
          next.edges[existingIdx] = op.edge;
          summary.push(`Replaced edge "${op.edge.id}" (${op.edge.from} -> ${op.edge.to})`);
        } else {
          next.edges.push(op.edge);
          summary.push(`Added edge "${op.edge.id}" (${op.edge.from} -> ${op.edge.to})`);
        }
        break;
      }
      case "update_edge": {
        const idx = next.edges.findIndex((e) => e.id === op.id);
        if (idx === -1) {
          return {
            ok: false,
            errors: [{ path: `edges.${op.id}`, message: `Edge "${op.id}" not found` }],
          };
        }
        next.edges[idx] = { ...next.edges[idx], ...op.patch };
        summary.push(`Updated edge "${op.id}"`);
        break;
      }
      case "remove_edge": {
        next.edges = next.edges.filter((e) => e.id !== op.id);
        summary.push(`Removed edge "${op.id}"`);
        break;
      }
      case "add_pillar": {
        const idx = next.pillars.findIndex((p) => p.id === op.pillar.id);
        if (idx >= 0) next.pillars[idx] = op.pillar;
        else next.pillars.push(op.pillar);
        summary.push(`Added/updated pillar "${op.pillar.name}"`);
        break;
      }
      case "update_pillar": {
        const idx = next.pillars.findIndex((p) => p.id === op.id);
        if (idx >= 0) {
          next.pillars[idx] = { ...next.pillars[idx], ...op.patch };
          summary.push(`Updated pillar "${op.id}"`);
        }
        break;
      }
      case "remove_pillar": {
        next.pillars = next.pillars.filter((p) => p.id !== op.id);
        summary.push(`Removed pillar "${op.id}"`);
        break;
      }
      case "add_world": {
        const idx = next.worlds.findIndex((w) => w.id === op.world.id);
        if (idx >= 0) next.worlds[idx] = op.world;
        else next.worlds.push(op.world);
        summary.push(`Added/updated world "${op.world.name}"`);
        break;
      }
      case "update_world": {
        const idx = next.worlds.findIndex((w) => w.id === op.id);
        if (idx >= 0) {
          next.worlds[idx] = { ...next.worlds[idx], ...op.patch };
          summary.push(`Updated world "${op.id}"`);
        }
        break;
      }
      case "remove_world": {
        next.worlds = next.worlds.filter((w) => w.id !== op.id);
        next.nodes = next.nodes.map((n) =>
          n.world === op.id ? { ...n, world: undefined } : n
        );
        summary.push(`Removed world "${op.id}"`);
        break;
      }
      case "add_group": {
        const idx = next.groups.findIndex((g) => g.id === op.group.id);
        if (idx >= 0) next.groups[idx] = op.group;
        else next.groups.push(op.group);
        summary.push(`Added/updated group "${op.group.name}"`);
        break;
      }
      case "update_group": {
        const idx = next.groups.findIndex((g) => g.id === op.id);
        if (idx >= 0) {
          next.groups[idx] = { ...next.groups[idx], ...op.patch };
          summary.push(`Updated group "${op.id}"`);
        }
        break;
      }
      case "remove_group": {
        next.groups = next.groups.filter((g) => g.id !== op.id);
        next.nodes = next.nodes.map((n) =>
          n.group === op.id ? { ...n, group: undefined } : n
        );
        summary.push(`Removed group "${op.id}"`);
        break;
      }
      case "add_annotation": {
        const idx = next.annotations.findIndex((a) => a.id === op.annotation.id);
        if (idx >= 0) next.annotations[idx] = op.annotation;
        else next.annotations.push(op.annotation);
        summary.push(`Added annotation "${op.annotation.text}"`);
        break;
      }
      case "remove_annotation": {
        next.annotations = next.annotations.filter((a) => a.id !== op.id);
        summary.push(`Removed annotation "${op.id}"`);
        break;
      }
      case "add_kedushah_level": {
        const idx = next.kedushahLevels.findIndex((k) => k.id === op.level.id);
        if (idx >= 0) next.kedushahLevels[idx] = op.level;
        else next.kedushahLevels.push(op.level);
        summary.push(`Added/updated Kedushah stratum "${op.level.name}" (y=${op.level.y})`);
        break;
      }
      case "remove_kedushah_level": {
        next.kedushahLevels = next.kedushahLevels.filter((k) => k.id !== op.id);
        summary.push(`Removed Kedushah stratum "${op.id}"`);
        break;
      }
      case "add_facet": {
        const idx = next.facets.findIndex((f) => f.id === op.facet.id);
        if (idx >= 0) next.facets[idx] = op.facet;
        else next.facets.push(op.facet);
        summary.push(`Added/updated study facet "${op.facet.name}"`);
        break;
      }
      case "update_facet": {
        const idx = next.facets.findIndex((f) => f.id === op.id);
        if (idx >= 0) {
          next.facets[idx] = { ...next.facets[idx], ...op.patch };
          summary.push(`Updated study facet "${op.id}"`);
        }
        break;
      }
      case "remove_facet": {
        next.facets = next.facets.filter((f) => f.id !== op.id);
        summary.push(`Removed study facet "${op.id}"`);
        break;
      }
      case "add_view": {
        const idx = next.views.findIndex((v) => v.id === op.view.id);
        if (idx >= 0) next.views[idx] = op.view;
        else next.views.push(op.view);
        summary.push(`Added camera view "${op.view.name}"`);
        break;
      }
      case "remove_view": {
        next.views = next.views.filter((v) => v.id !== op.id);
        summary.push(`Removed camera view "${op.id}"`);
        break;
      }
      case "translate_nodes": {
        const targetSet = op.nodeIds ? new Set(op.nodeIds) : null;
        next.nodes = next.nodes.map((n) => {
          if (!targetSet || targetSet.has(n.id)) {
            return {
              ...n,
              position: [
                Number((n.position[0] + op.delta[0]).toFixed(3)),
                Number((n.position[1] + op.delta[1]).toFixed(3)),
                Number((n.position[2] + op.delta[2]).toFixed(3)),
              ],
            };
          }
          return n;
        });
        summary.push(
          `Translated ${
            targetSet ? targetSet.size : next.nodes.length
          } nodes by [${op.delta.join(", ")}]`
        );
        break;
      }
    }
  }

  next.metadata.updatedAt = new Date().toISOString();

  const validated = parseKab3D(next);
  if (!validated.ok) {
    return { ok: false, errors: validated.errors };
  }

  return {
    ok: true,
    doc: validated.doc,
    appliedCount: ops.length,
    summary,
  };
}
