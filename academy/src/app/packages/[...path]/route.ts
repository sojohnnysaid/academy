// Serves extracted SCORM content same-origin (spike 01 requirement),
// streaming from the storage adapter so an S3 backend works unchanged.
import { NextRequest, NextResponse } from "next/server";
import { storage } from "@/lib/storage";
import { requireUser } from "@/lib/session";

const MIME: Record<string, string> = {
  ".html": "text/html", ".htm": "text/html", ".js": "text/javascript",
  ".css": "text/css", ".json": "application/json", ".xml": "application/xml",
  ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".png": "image/png",
  ".gif": "image/gif", ".svg": "image/svg+xml", ".mp3": "audio/mpeg",
  ".mp4": "video/mp4", ".woff": "font/woff", ".woff2": "font/woff2",
  ".swf": "application/x-shockwave-flash", ".pdf": "application/pdf",
};

export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ path: string[] }> },
) {
  const user = await requireUser();
  if (!user) return new NextResponse("unauthorized", { status: 401 });

  const key = `courses/${(await params).path.join("/")}`;
  try {
    if (!(await storage.exists(key))) return new NextResponse("not found", { status: 404 });
    const buf = await storage.get(key);
    const ext = key.slice(key.lastIndexOf(".")).toLowerCase();
    return new NextResponse(new Uint8Array(buf), {
      headers: { "content-type": MIME[ext] ?? "application/octet-stream" },
    });
  } catch {
    return new NextResponse("bad request", { status: 400 });
  }
}
