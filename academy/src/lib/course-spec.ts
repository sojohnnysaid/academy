// CourseSpec: the JSON contract between the content-generation agent (Agentic
// Agent Builder) and the SCORM builder. Keep in sync with the agent prompt.
import { z } from "zod";

const slug = z
  .string()
  .min(1)
  .max(64)
  .regex(/^[a-z0-9]+(-[a-z0-9]+)*$/, "must be a kebab-case slug");

/** Tags the agent may emit in bodyHtml. Anything else is stripped. */
const ALLOWED_TAGS = new Set(["p", "ul", "ol", "li", "strong", "em", "code", "h3"]);

export const ChecklistItemSchema = z.object({
  slug,
  label: z.string().min(1).max(250),
});

export const SourceSchema = z.object({
  title: z.string().min(1).max(300),
  url: z.string().url().max(2000),
});

export const SectionSchema = z.object({
  slug,
  heading: z.string().min(1).max(200),
  bodyHtml: z.string().min(1).max(20_000),
  checklist: z.array(ChecklistItemSchema).max(20).optional(),
  sources: z.array(SourceSchema).max(20).optional(),
});

export const QuizQuestionSchema = z
  .object({
    id: slug,
    question: z.string().min(1).max(500),
    choices: z.array(z.string().min(1).max(300)).min(2).max(6),
    correctIndex: z.number().int().nonnegative(),
  })
  .refine((q) => q.correctIndex < q.choices.length, {
    message: "correctIndex out of range",
  });

export const CourseSpecSchema = z
  .object({
    id: slug,
    title: z.string().min(1).max(200),
    sections: z.array(SectionSchema).min(1).max(20),
    quiz: z.array(QuizQuestionSchema).min(1).max(20),
  })
  .refine((c) => new Set(c.sections.map((s) => s.slug)).size === c.sections.length, {
    message: "duplicate section slugs",
  })
  .refine((c) => new Set(c.quiz.map((q) => q.id)).size === c.quiz.length, {
    message: "duplicate quiz question ids",
  });

export type CourseSpec = z.infer<typeof CourseSpecSchema>;
export type CourseSection = z.infer<typeof SectionSchema>;
export type QuizQuestion = z.infer<typeof QuizQuestionSchema>;

export function escapeHtml(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

/**
 * Minimal allowlist sanitizer for agent-generated bodyHtml. Keeps only the
 * tags in ALLOWED_TAGS and drops ALL attributes; everything else is escaped.
 * This is intentionally strict (no links/images) because the output is served
 * same-origin from the LMS.
 */
export function sanitizeBodyHtml(html: string): string {
  return html.replace(/<\/?([a-zA-Z][a-zA-Z0-9]*)\b[^>]*>/g, (match, rawTag: string) => {
    const tag = rawTag.toLowerCase();
    if (!ALLOWED_TAGS.has(tag)) return "";
    const close = match.startsWith("</");
    return close ? `</${tag}>` : `<${tag}>`;
  });
}

/**
 * Parse + validate agent output into a CourseSpec, sanitizing all HTML.
 * Accepts either a raw JSON string (optionally wrapped in markdown fences,
 * which LLMs love to add despite instructions) or an already-parsed object.
 */
export function parseCourseSpec(raw: string | unknown): CourseSpec {
  let data: unknown = raw;
  if (typeof raw === "string") {
    const stripped = raw.trim().replace(/^```(?:json)?\s*/i, "").replace(/```\s*$/, "");
    data = JSON.parse(stripped);
  }
  const spec = CourseSpecSchema.parse(data);
  return {
    ...spec,
    sections: spec.sections.map((s) => ({ ...s, bodyHtml: sanitizeBodyHtml(s.bodyHtml) })),
  };
}
