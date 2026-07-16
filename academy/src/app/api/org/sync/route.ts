import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { db } from "@/lib/db";
import { requireGovernanceCaller } from "../../governance/auth";

// Org sync, shaped after Agentic's people indexing API (bulkindexemployees):
// each employee carries a managerEmail pointer and the reporting tree is
// derived from it. A Agentic agent (or a script reading the Agentic org-chart
// export) can push the hierarchy here with the same bearer token used for
// the governance API. Unknown emails are pre-registered as learners with a
// placeholder identity that is adopted on their first real sign-in.
const Employee = z.object({
  email: z.string().email(),
  managerEmail: z.string().email().nullable().optional(),
  firstName: z.string().optional(),
  lastName: z.string().optional(),
  name: z.string().optional(),
});
const Body = z.object({ employees: z.array(Employee).min(1) });

export async function GET(req: NextRequest) {
  const caller = await requireGovernanceCaller(req);
  if (!caller) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const users = await db.user.findMany({
    select: { email: true, name: true, role: true, manager: { select: { email: true } } },
    orderBy: { email: "asc" },
  });
  return NextResponse.json({
    employees: users.map((u) => ({
      email: u.email,
      name: u.name,
      role: u.role,
      managerEmail: u.manager?.email ?? null,
    })),
  });
}

export async function POST(req: NextRequest) {
  const caller = await requireGovernanceCaller(req);
  if (!caller) return NextResponse.json({ error: "unauthorized" }, { status: 401 });

  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 });
  }
  const employees = parsed.data.employees.map((e) => ({
    ...e,
    email: e.email.toLowerCase(),
    managerEmail: e.managerEmail?.toLowerCase() ?? null,
    displayName:
      e.name ?? ([e.firstName, e.lastName].filter(Boolean).join(" ") || null),
  }));

  let created = 0;
  // Pass 1: make sure every referenced person exists (targets first so
  // manager links in pass 2 always resolve).
  const emails = new Set(employees.flatMap((e) => [e.email, ...(e.managerEmail ? [e.managerEmail] : [])]));
  const existing = await db.user.findMany({
    where: { email: { in: [...emails] } },
    select: { id: true, email: true },
  });
  const idByEmail = new Map(existing.map((u) => [u.email, u.id]));
  for (const email of emails) {
    if (idByEmail.has(email)) continue;
    const emp = employees.find((e) => e.email === email);
    const user = await db.user.create({
      data: {
        email,
        name: emp?.displayName ?? null,
        // adopted (replaced with the real Agentic sub) on first sign-in
        agenticSub: `pending:${email}`,
      },
    });
    idByEmail.set(email, user.id);
    created++;
  }

  // Pass 2: wire manager edges.
  let linked = 0;
  for (const e of employees) {
    const userId = idByEmail.get(e.email)!;
    const managerId = e.managerEmail ? (idByEmail.get(e.managerEmail) ?? null) : null;
    if (managerId === userId) continue;
    await db.user.update({
      where: { id: userId },
      data: { managerId, ...(e.displayName ? { name: e.displayName } : {}) },
    });
    linked++;
  }

  return NextResponse.json({
    ok: true,
    by: caller.identity,
    received: employees.length,
    created,
    updated: linked,
  });
}
