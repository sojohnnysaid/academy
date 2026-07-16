// Calls the Agentic "Academy Course Builder" agent (Agents API, runs/wait) to
// produce a CourseSpec. Falls back to a deterministic mock when the agent
// isn't configured, so the pipeline is testable without Agentic credentials.
import { config } from "./config";
import { CourseSpec, parseCourseSpec } from "./course-spec";

export type CourseRequest = {
  topic: string;
  audience: string;
  sections?: number;
};

export function isAgentConfigured(): boolean {
  return Boolean(config.courseAgentToken && config.courseAgentId);
}

export async function generateCourseSpec(req: CourseRequest): Promise<CourseSpec> {
  if (!isAgentConfigured()) return mockCourseSpec(req);

  const res = await fetch(`${config.courseAgentBackend}/rest/api/v1/agents/runs/wait`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${config.courseAgentToken}`,
      "Content-Type": "application/json",
      ...(config.courseAgentActAs ? { "X-Agentic-ActAs": config.courseAgentActAs } : {}),
    },
    body: JSON.stringify({
      agent_id: config.courseAgentId,
      // Keys must match the agent's input form field names exactly.
      input: {
        "Course Topic": req.topic,
        "Target Audience": req.audience,
        "Number of Sections": String(req.sections ?? 4),
      },
    }),
  });

  if (!res.ok) {
    throw new Error(`Agent run failed: ${res.status} ${await res.text()}`);
  }

  const run = await res.json();
  const text = extractAgentText(run);
  if (!text) throw new Error("Agent run returned no text content.");
  return parseCourseSpec(text);
}

/* eslint-disable @typescript-eslint/no-explicit-any */
function extractAgentText(run: any): string {
  const messages = run?.messages ?? [];
  // The final assistant message carries the JSON payload.
  for (let i = messages.length - 1; i >= 0; i--) {
    const m = messages[i];
    if (m?.role && m.role !== "AGENTIC_AI" && m.role !== "assistant") continue;
    const content = m?.content;
    if (typeof content === "string" && content.trim()) return content;
    if (Array.isArray(content)) {
      const text = content
        .map((c: any) => (typeof c === "string" ? c : (c?.text ?? "")))
        .join("")
        .trim();
      if (text) return text;
    }
  }
  return "";
}

/** Deterministic placeholder spec used until the real agent is wired up. */
export function mockCourseSpec(req: CourseRequest): CourseSpec {
  const slugify = (s: string) =>
    s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 60) ||
    "course";
  const n = Math.min(Math.max(req.sections ?? 4, 1), 8);
  const spec: CourseSpec = {
    id: `${slugify(req.topic)}-${Date.now().toString(36)}`,
    title: `${req.topic} (Generated Draft)`,
    sections: Array.from({ length: n }, (_, i) => ({
      slug: `module-${i + 1}`,
      heading: `Module ${i + 1}: ${req.topic}`,
      bodyHtml:
        `<p><strong>Placeholder content</strong> for a course on <code>${req.topic}</code>, ` +
        `written for ${req.audience}. When the Agentic agent is configured ` +
        `(<code>COURSE_AGENT_TOKEN</code> + <code>COURSE_AGENT_ID</code>), this section will be ` +
        `grounded in internal documentation.</p>` +
        `<ul><li>Key concept one</li><li>Key concept two</li><li>Key concept three</li></ul>`,
      checklist:
        i === 0
          ? [{ slug: "reviewed-material", label: "I reviewed this module's material" }]
          : undefined,
      sources: [{ title: "Mock source (agent not configured)", url: "https://example.com" }],
    })),
    quiz: [
      {
        id: "q1",
        question: `What is this course about?`,
        choices: [req.topic, "Something else", "Nothing", "Unknown"],
        correctIndex: 0,
      },
      {
        id: "q2",
        question: `Who is the intended audience?`,
        choices: ["Everyone", req.audience, "Nobody", "Robots"],
        correctIndex: 1,
      },
    ],
  };
  // Mock bodyHtml contains only allowed tags, but run it through the same
  // parse path the real agent output uses.
  return parseCourseSpec(spec);
}
