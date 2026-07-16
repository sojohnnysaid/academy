"use server";

import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/session";

export async function enroll(pathId: string) {
  const user = await requireUser();
  if (!user) throw new Error("unauthorized");
  await db.enrollment.upsert({
    where: { userId_pathId: { userId: user.userId, pathId } },
    create: { userId: user.userId, pathId },
    update: {},
  });
  revalidatePath("/paths");
  revalidatePath(`/paths/${pathId}`);
}
