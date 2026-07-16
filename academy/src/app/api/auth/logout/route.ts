import { NextResponse } from "next/server";
import { getSession } from "@/lib/session";
import { config } from "@/lib/config";

export async function POST() {
  const session = await getSession();
  session.destroy();
  return NextResponse.redirect(config.appOrigin, 303);
}
