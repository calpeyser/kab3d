import {
  Kab3DDocument,
  Kab3DDocumentSchema,
  Kab3DOperation,
  Kab3DOperationSchema,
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

/**
 * Check referential integrity and uniqueness constraints beyond Zod types.
 */
export function validateReferentialIntegrity(doc: Kab3DDocument): ValidationIssue[] {
  const issues: ValidationIssue[] = [];

  const checkUnique = (items: { id: string }[], label: string) => {
    const seen = new Set<string>();
    for (const item of items) {
      if (seen.has(item.id)) {
        issues.push({ path: label, message: `Duplicate ${label} id: "${item.id}"` });
      }
      seen.add(item.id);
    }
    return seen;
  };

  const nodeIds = checkUnique(doc.nodes, "nodes");
  checkUnique(doc.edges, "edges");
  const worldIds = checkUnique(doc.worlds, "worlds");
  checkUnique(doc.pillars, "pillars");
  const groupIds = checkUnique(doc.groups, "groups");
  checkUnique(doc.annotations, "annotations");
  checkUnique(doc.views, "views");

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
  }

  for (const node of doc.nodes) {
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
            message: `Invalid JSON syntax: ${err instanceof Error ? err.message : String(err)}`,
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
        // Cascade remove dangling edges & group references
        next.edges = next.edges.filter((e) => e.from !== op.id && e.to !== op.id);
        next.groups = next.groups.map((g) => ({
          ...g,
          nodeIds: g.nodeIds.filter((nid) => nid !== op.id),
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
          `Translated ${targetSet ? targetSet.size : next.nodes.length} nodes by [${op.delta.join(", ")}]`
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
