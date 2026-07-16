"use server";

import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/session";
import { getOrgVisibility } from "@/lib/org";

// Managers assign learning paths to people in their reporting subtree
// (admins to anyone). Assignment = enrollment on the learner's behalf.
export async function assignPathToReport(formData: FormData) {
  const viewer = await requireUser();
  if (!viewer) throw new Error("unauthorized");
  const userId = String(formData.get("userId"));
  const pathId = String(formData.get("pathId"));
  if (!userId || !pathId) return;
  const { visibleIds } = await getOrgVisibility(viewer);
  if (userId === viewer.userId || !visibleIds.has(userId)) throw new Error("not your report");
  await db.enrollment.upsert({
    where: { userId_pathId: { userId, pathId } },
    create: { userId, pathId },
    update: {},
  });
  revalidatePath("/team");
  revalidatePath("/paths");
}

export async function unassignPathFromReport(formData: FormData) {
  const viewer = await requireUser();
  if (!viewer) throw new Error("unauthorized");
  const userId = String(formData.get("userId"));
  const pathId = String(formData.get("pathId"));
  if (!userId || !pathId) return;
  const { visibleIds } = await getOrgVisibility(viewer);
  if (userId === viewer.userId || !visibleIds.has(userId)) throw new Error("not your report");
  await db.enrollment.deleteMany({ where: { userId, pathId, completedAt: null } });
  revalidatePath("/team");
  revalidatePath("/paths");
}
