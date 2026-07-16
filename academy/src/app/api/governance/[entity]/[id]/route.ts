import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import {
  CONTENT_STATUSES,
  FRESHNESS_LEVELS,
  resolveCourseGovernance,
  resolvePathGovernance,
} from "@/lib/governance";
import { requireGovernanceCaller } from "../../auth";

// GET  /api/governance/course/:id  |  /api/governance/path/:id
//   → full governance state (status, freshness, team, effective approvers).
// PATCH same URLs with JSON body { status?, freshness?, freshnessNote? }
//   → update status and/or freshness. Freshness updates stamp
//     freshnessUpdatedAt/By with the caller identity (e.g. "agent:agentic"),
//     so a Agentic agent can rate content by calling PATCH with a bearer token.

type Params = { params: Promise<{ entity: string; id: string }> };

const patchSchema = z
  .object({
    status: z.enum(CONTENT_STATUSES).optional(),
    freshness: z.enum(FRESHNESS_LEVELS).optional(),
    freshnessNote: z.string().max(500).optional(),
  })
  .refine((b) => b.status || b.freshness, {
    message: "provide status and/or freshness",
  });

function resolve(entity: string, id: string) {
  if (entity === "course") return resolveCourseGovernance(id);
  if (entity === "path") return resolvePathGovernance(id);
  return Promise.resolve(null);
}

export async function GET(req: NextRequest, { params }: Params) {
  const caller = await requireGovernanceCaller(req);
  if (!caller) return NextResponse.json({ error: "unauthorized" }, { status: 401 });

  const { entity, id } = await params;
  if (!["course", "path"].includes(entity)) {
    return NextResponse.json({ error: "entity must be course or path" }, { status: 400 });
  }
  const state = await resolve(entity, id);
  if (!state) return NextResponse.json({ error: "not found" }, { status: 404 });
  return NextResponse.json({ type: entity, id, ...state });
}

export async function PATCH(req: NextRequest, { params }: Params) {
  const caller = await requireGovernanceCaller(req);
  if (!caller) return NextResponse.json({ error: "unauthorized" }, { status: 401 });

  const { entity, id } = await params;
  if (!["course", "path"].includes(entity)) {
    return NextResponse.json({ error: "entity must be course or path" }, { status: 400 });
  }
  const parsed = patchSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json(
      { error: "invalid body", details: parsed.error.flatten() },
      { status: 400 },
    );
  }
  const { status, freshness, freshnessNote } = parsed.data;

  const data: Record<string, unknown> = {};
  if (status) data.status = status;
  if (freshness) {
    data.freshness = freshness;
    data.freshnessNote = freshnessNote?.trim() || null;
    data.freshnessUpdatedAt = new Date();
    data.freshnessUpdatedBy = caller.identity;
  }

  try {
    if (entity === "course") await db.course.update({ where: { id }, data });
    else await db.learningPath.update({ where: { id }, data });
  } catch {
    return NextResponse.json({ error: "not found" }, { status: 404 });
  }

  revalidatePath("/admin");
  revalidatePath("/admin/courses");
  revalidatePath("/admin/paths");
  revalidatePath("/paths");

  const state = await resolve(entity, id);
  return NextResponse.json({ type: entity, id, updatedBy: caller.identity, ...state });
}
