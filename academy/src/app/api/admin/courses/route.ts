import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { ingestCoursePackage, IngestError } from "@/lib/course-ingest";
import { requireUser } from "@/lib/session";

export async function GET() {
  const user = await requireUser();
  if (!user) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const courses = await db.course.findMany({ orderBy: { createdAt: "desc" } });
  return NextResponse.json(courses);
}

export async function POST(req: NextRequest) {
  const user = await requireUser();
  if (!user?.isAdmin) return NextResponse.json({ error: "admin only" }, { status: 403 });

  const form = await req.formData();
  const file = form.get("package");
  if (!(file instanceof File)) {
    return NextResponse.json({ error: "No file uploaded" }, { status: 400 });
  }

  try {
    const course = await ingestCoursePackage(Buffer.from(await file.arrayBuffer()));
    return NextResponse.json(course);
  } catch (e) {
    const message = e instanceof IngestError ? e.message : String(e);
    return NextResponse.json({ error: message }, { status: 422 });
  }
}
