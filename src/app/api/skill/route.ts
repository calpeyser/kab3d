import { NextResponse } from "next/server";
import { loadKab3DSkill } from "@/lib/skill";

export async function GET() {
  const skill = loadKab3DSkill();
  return new NextResponse(skill, {
    headers: {
      "Content-Type": "text/markdown; charset=utf-8",
    },
  });
}
