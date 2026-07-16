import { notFound, redirect } from "next/navigation";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/session";
import { Player } from "./player";

export default async function PlayerPage({
  params,
}: {
  params: Promise<{ courseId: string }>;
}) {
  const user = await requireUser();
  if (!user) redirect("/");

  const { courseId } = await params;
  const course = await db.course.findUnique({ where: { id: courseId } });
  if (!course) notFound();

  const attempt = await db.attempt.findUnique({
    where: { userId_courseId: { userId: user.userId, courseId } },
  });

  // Launchable SCOs from the manifest item tree; courses ingested before
  // identifiers were captured fall back to single-SCO mode via launchHref.
  const items = (course.items as { identifier?: string; title?: string; launchHref?: string }[]) ?? [];
  let scos = items
    .filter((i) => i.identifier && i.launchHref)
    .map((i) => ({ id: i.identifier!, title: i.title ?? "(untitled)", href: i.launchHref! }));
  if (scos.length === 0) {
    scos = [{ id: "sco-0", title: course.title, href: course.launchHref }];
  }

  return (
    <Player
      courseId={course.id}
      title={course.title}
      packageBase={`/packages/${course.id}/`}
      scos={scos}
      savedCmi={(attempt?.cmi as Record<string, unknown>) ?? null}
      savedScoCmi={(attempt?.scoCmi as Record<string, Record<string, unknown>>) ?? null}
      savedCurrentScoId={attempt?.currentScoId ?? null}
    />
  );
}
