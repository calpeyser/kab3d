import fs from "node:fs";
import path from "node:path";

let cachedSkill: string | null = null;

/**
 * Load the authoritative Kab3D DSL skill file from skills/kab3d-dsl/SKILL.md
 * so the embedded Grok chatbot uses the exact same specification as external agents.
 */
export function loadKab3DSkill(): string {
  if (cachedSkill) return cachedSkill;
  const skillPath = path.join(process.cwd(), "skills", "kab3d-dsl", "SKILL.md");
  try {
    cachedSkill = fs.readFileSync(skillPath, "utf-8");
    return cachedSkill;
  } catch {
    return "You are a Kab3D DSL v1 expert. Return valid JSON with { explanation, operations, suggestedFollowups }.";
  }
}
