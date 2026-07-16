import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { requireGovernanceCaller } from "./auth";
import { resolveCourseGovernance, resolvePathGovernance } from "@/lib/governance";

// Machine-readable governance inventory, designed for agents (e.g. a Agentic
// agent auditing freshness). Returns every course and learning path with
// team, status, freshness, and effective approvers/delegates per domain.
//
// Auth: admin session cookie, or `Authorization: Bearer <GOVERNANCE_API_TOKEN>`.
export async function GET(req: NextRequest) {
  const caller = await requireGovernanceCaller(req);
  if (!caller) return NextResponse.json({ error: "unauthorized" }, { status: 401 });

  const [courses, paths] = await Promise.all([
    db.course.findMany({ orderBy: { title: "asc" }, select: { id: true, title: true } }),
    db.learningPath.findMany({ orderBy: { title: "asc" }, select: { id: true, title: true } }),
  ]);

  const [courseStates, pathStates] = await Promise.all([
    Promise.all(courses.map((c) => resolveCourseGovernance(c.id))),
    Promise.all(paths.map((p) => resolvePathGovernance(p.id))),
  ]);

  return NextResponse.json({
    statuses: ["DRAFT", "IN_REVIEW", "APPROVED", "DEPRECATED"],
    freshnessLevels: ["GREEN", "YELLOW", "RED"],
    courses: courses.map((c, i) => ({ type: "course", id: c.id, title: c.title, ...courseStates[i] })),
    paths: paths.map((p, i) => ({ type: "path", id: p.id, title: p.title, ...pathStates[i] })),
  });
}
