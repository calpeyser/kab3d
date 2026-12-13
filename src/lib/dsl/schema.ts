import { z } from "zod";

export const Vec3Schema = z.tuple([z.number(), z.number(), z.number()]);
export type Vec3 = z.infer<typeof Vec3Schema>;

export const HexColorSchema = z
  .string()
  .regex(/^#[0-9a-fA-F]{6}$/, "Color must be a 6-digit hex string like #d4a843");

export const NodeKindSchema = z.enum([
  "sephirah",
  "daat",
  "partzuf",
  "world_anchor",
  "vessel",
  "light",
  "custom",
]);
export type NodeKind = z.infer<typeof NodeKindSchema>;

export const NodeGeometrySchema = z.enum([
  "sphere",
  "ringed_sphere",
  "octahedron",
  "icosahedron",
  "dodecahedron",
  "torus",
  "crystal",
]);
export type NodeGeometry = z.infer<typeof NodeGeometrySchema>;

export const PillarAlignmentSchema = z.enum(["right", "center", "left", "none"]);
export type PillarAlignment = z.infer<typeof PillarAlignmentSchema>;

export const OrbitalRingSchema = z.object({
  radius: z.number().positive(),
  tube: z.number().positive().default(0.02),
  color: HexColorSchema,
  opacity: z.number().min(0).max(1).default(0.55),
  tilt: Vec3Schema.default([0.35, 0, 0]),
  speed: z.number().default(0.25),
});
export type OrbitalRing = z.infer<typeof OrbitalRingSchema>;

export const NodeAttributesSchema = z
  .object({
    sefirahIndex: z.number().int().min(0).max(11).optional(),
    divineName: z.string().optional(),
    divineNameHebrew: z.string().optional(),
    angelicOrder: z.string().optional(),
    element: z.string().optional(),
    soulLevel: z.string().optional(),
    bodyPart: z.string().optional(),
    planet: z.string().optional(),
    omerDay: z.string().optional(),
    summary: z.string().optional(),
    sources: z.array(z.string()).optional(),
    custom: z.record(z.string(), z.string()).optional(),
  })
  .default({});
export type NodeAttributes = z.infer<typeof NodeAttributesSchema>;

export const Kab3DNodeSchema = z.object({
  id: z.string().min(1).regex(/^[a-z0-9][a-z0-9-_]*$/, "ID must be lowercase alphanumeric with hyphens/underscores"),
  name: z.string().min(1),
  hebrew: z.string().default(""),
  meaning: z.string().default(""),
  kind: NodeKindSchema.default("sephirah"),
  position: Vec3Schema,
  radius: z.number().min(0.15).max(3.5).default(0.62),
  geometry: NodeGeometrySchema.default("sphere"),
  color: HexColorSchema.default("#d4a843"),
  emissive: HexColorSchema.default("#7a5c18"),
  emissiveIntensity: z.number().min(0).max(3).default(0.45),
  opacity: z.number().min(0.05).max(1).default(0.95),
  wireframe: z.boolean().default(false),
  pillar: PillarAlignmentSchema.default("center"),
  world: z.string().optional(),
  group: z.string().optional(),
  orbitals: z.array(OrbitalRingSchema).default([]),
  attributes: NodeAttributesSchema,
});
export type Kab3DNode = z.infer<typeof Kab3DNodeSchema>;

export const EdgeKindSchema = z.enum([
  "path",
  "channel",
  "lightning",
  "emanation",
  "reflection",
  "axis",
]);
export type EdgeKind = z.infer<typeof EdgeKindSchema>;

export const EdgeDirectionSchema = z.enum([
  "bidirectional",
  "forward",
  "backward",
]);
export type EdgeDirection = z.infer<typeof EdgeDirectionSchema>;

export const EdgeCurveSchema = z.enum(["straight", "arc", "helix"]);
export type EdgeCurve = z.infer<typeof EdgeCurveSchema>;

export const LetterTypeSchema = z.enum([
  "mother",
  "double",
  "simple",
  "channel",
]);
export type LetterType = z.infer<typeof LetterTypeSchema>;

export const Kab3DEdgeSchema = z.object({
  id: z.string().min(1).regex(/^[a-z0-9][a-z0-9-_]*$/, "Edge ID must be lowercase alphanumeric with hyphens/underscores"),
  from: z.string().min(1),
  to: z.string().min(1),
  label: z.string().default(""),
  hebrewLetter: z.string().default(""),
  letterName: z.string().default(""),
  letterType: LetterTypeSchema.default("channel"),
  kind: EdgeKindSchema.default("channel"),
  direction: EdgeDirectionSchema.default("bidirectional"),
  curve: EdgeCurveSchema.default("straight"),
  curveOffset: Vec3Schema.default([0, 0, 0]),
  color: HexColorSchema.default("#8ba4d0"),
  radius: z.number().min(0.01).max(0.25).default(0.035),
  opacity: z.number().min(0.05).max(1).default(0.75),
  dashed: z.boolean().default(false),
  flowSpeed: z.number().min(0).max(4).default(0.6),
  description: z.string().default(""),
});
export type Kab3DEdge = z.infer<typeof Kab3DEdgeSchema>;

export const Kab3DPillarSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  hebrew: z.string().default(""),
  x: z.number(),
  color: HexColorSchema.default("#3b4f7a"),
  description: z.string().default(""),
  visible: z.boolean().default(true),
});
export type Kab3DPillar = z.infer<typeof Kab3DPillarSchema>;

export const Kab3DWorldSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  hebrew: z.string().default(""),
  y: z.number(),
  radius: z.number().positive().default(6.5),
  color: HexColorSchema.default("#283a66"),
  opacity: z.number().min(0.02).max(0.8).default(0.16),
  description: z.string().default(""),
  visible: z.boolean().default(true),
});
export type Kab3DWorld = z.infer<typeof Kab3DWorldSchema>;

export const Kab3DGroupSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  hebrew: z.string().default(""),
  kind: z.enum(["triad", "partzuf", "middot", "mochin", "world_group", "custom"]).default("triad"),
  nodeIds: z.array(z.string()).default([]),
  color: HexColorSchema.default("#d4a843"),
  opacity: z.number().min(0.02).max(0.6).default(0.12),
  showHull: z.boolean().default(true),
  description: z.string().default(""),
});
export type Kab3DGroup = z.infer<typeof Kab3DGroupSchema>;

export const Kab3DAnnotationSchema = z.object({
  id: z.string().min(1),
  text: z.string().min(1),
  hebrew: z.string().default(""),
  position: Vec3Schema,
  color: HexColorSchema.default("#f7e09b"),
  scale: z.number().min(0.5).max(2.5).default(1),
});
export type Kab3DAnnotation = z.infer<typeof Kab3DAnnotationSchema>;

export const Kab3DViewSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  position: Vec3Schema,
  target: Vec3Schema.default([0, 0, 0]),
  description: z.string().default(""),
});
export type Kab3DView = z.infer<typeof Kab3DViewSchema>;

export const Kab3DSceneSchema = z.object({
  background: HexColorSchema.default("#05070e"),
  fogColor: HexColorSchema.default("#070b18"),
  fogDensity: z.number().min(0).max(0.12).default(0.018),
  ambientLight: z.number().min(0.1).max(2.5).default(0.75),
  stars: z.boolean().default(true),
  showGrid: z.boolean().default(false),
  bloomStrength: z.number().min(0).max(2).default(0.7),
  initialCamera: z
    .object({
      position: Vec3Schema.default([0, 0.5, 14]),
      target: Vec3Schema.default([0, 0, 0]),
    })
    .default({ position: [0, 0.5, 14], target: [0, 0, 0] }),
});
export type Kab3DScene = z.infer<typeof Kab3DSceneSchema>;

export const Kab3DMetadataSchema = z.object({
  id: z.string().min(1).regex(/^[a-z0-9][a-z0-9-_]*$/, "Document ID must be lowercase slug"),
  title: z.string().min(1),
  subtitle: z.string().default(""),
  tradition: z.string().default("Lurianic / Zoharic"),
  author: z.string().default("Kab3D Studio"),
  description: z.string().default(""),
  tags: z.array(z.string()).default([]),
  updatedAt: z.string().default(() => new Date().toISOString()),
});
export type Kab3DMetadata = z.infer<typeof Kab3DMetadataSchema>;

export const Kab3DDocumentSchema = z.object({
  schemaVersion: z.literal("kab3d/v1").default("kab3d/v1"),
  metadata: Kab3DMetadataSchema,
  scene: Kab3DSceneSchema.default({
    background: "#05070e",
    fogColor: "#070b18",
    fogDensity: 0.018,
    ambientLight: 0.75,
    stars: true,
    showGrid: false,
    bloomStrength: 0.7,
    initialCamera: { position: [0, 0.5, 14], target: [0, 0, 0] },
  }),
  pillars: z.array(Kab3DPillarSchema).default([]),
  worlds: z.array(Kab3DWorldSchema).default([]),
  groups: z.array(Kab3DGroupSchema).default([]),
  nodes: z.array(Kab3DNodeSchema).default([]),
  edges: z.array(Kab3DEdgeSchema).default([]),
  annotations: z.array(Kab3DAnnotationSchema).default([]),
  views: z.array(Kab3DViewSchema).default([]),
});
export type Kab3DDocument = z.infer<typeof Kab3DDocumentSchema>;

/**
 * Structured mutation operations that the chatbot or programmatic tools
 * can apply incrementally to an existing Kab3DDocument.
 */
export const Kab3DOperationSchema = z.discriminatedUnion("op", [
  z.object({
    op: z.literal("set_metadata"),
    patch: Kab3DMetadataSchema.partial(),
  }),
  z.object({
    op: z.literal("update_scene"),
    patch: Kab3DSceneSchema.partial(),
  }),
  z.object({
    op: z.literal("add_node"),
    node: Kab3DNodeSchema,
  }),
  z.object({
    op: z.literal("update_node"),
    id: z.string().min(1),
    patch: Kab3DNodeSchema.omit({ id: true }).partial(),
  }),
  z.object({
    op: z.literal("remove_node"),
    id: z.string().min(1),
  }),
  z.object({
    op: z.literal("add_edge"),
    edge: Kab3DEdgeSchema,
  }),
  z.object({
    op: z.literal("update_edge"),
    id: z.string().min(1),
    patch: Kab3DEdgeSchema.omit({ id: true }).partial(),
  }),
  z.object({
    op: z.literal("remove_edge"),
    id: z.string().min(1),
  }),
  z.object({
    op: z.literal("add_pillar"),
    pillar: Kab3DPillarSchema,
  }),
  z.object({
    op: z.literal("update_pillar"),
    id: z.string().min(1),
    patch: Kab3DPillarSchema.omit({ id: true }).partial(),
  }),
  z.object({
    op: z.literal("remove_pillar"),
    id: z.string().min(1),
  }),
  z.object({
    op: z.literal("add_world"),
    world: Kab3DWorldSchema,
  }),
  z.object({
    op: z.literal("update_world"),
    id: z.string().min(1),
    patch: Kab3DWorldSchema.omit({ id: true }).partial(),
  }),
  z.object({
    op: z.literal("remove_world"),
    id: z.string().min(1),
  }),
  z.object({
    op: z.literal("add_group"),
    group: Kab3DGroupSchema,
  }),
  z.object({
    op: z.literal("update_group"),
    id: z.string().min(1),
    patch: Kab3DGroupSchema.omit({ id: true }).partial(),
  }),
  z.object({
    op: z.literal("remove_group"),
    id: z.string().min(1),
  }),
  z.object({
    op: z.literal("add_annotation"),
    annotation: Kab3DAnnotationSchema,
  }),
  z.object({
    op: z.literal("remove_annotation"),
    id: z.string().min(1),
  }),
  z.object({
    op: z.literal("add_view"),
    view: Kab3DViewSchema,
  }),
  z.object({
    op: z.literal("remove_view"),
    id: z.string().min(1),
  }),
  z.object({
    op: z.literal("translate_nodes"),
    nodeIds: z.array(z.string()).optional(),
    delta: Vec3Schema,
  }),
]);
export type Kab3DOperation = z.infer<typeof Kab3DOperationSchema>;

export const ChatMutationPayloadSchema = z.object({
  explanation: z.string(),
  operations: z.array(Kab3DOperationSchema).optional(),
  replaceDocument: Kab3DDocumentSchema.optional(),
  suggestedFollowups: z.array(z.string()).optional(),
});
export type ChatMutationPayload = z.infer<typeof ChatMutationPayloadSchema>;
