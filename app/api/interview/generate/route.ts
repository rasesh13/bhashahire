import { generateInterviewQuestions } from "@/lib/backend/interview";
import { opportunitySchema, userProfileSchema } from "@/lib/backend/schemas";
import { assessOpportunity } from "@/lib/backend/matching-engine";
import { rateLimit } from "@/lib/backend/rate-limit";

export async function POST(request: Request) {
  if (!rateLimit(`interview:${request.headers.get("x-forwarded-for") || "local"}`, 30)) return Response.json({ error: "Too many interview requests. Please wait a minute." }, { status: 429 });
  const body = await request.json().catch(() => null) as { profile?: unknown; opportunity?: unknown; language?: string } | null;
  const profile = userProfileSchema.safeParse(body?.profile);
  const opportunity = opportunitySchema.safeParse(body?.opportunity);
  if (!profile.success || !opportunity.success) return Response.json({ error: "A valid profile and opportunity are required" }, { status: 400, headers: { "cache-control": "no-store" } });
  const assessment = assessOpportunity(profile.data, opportunity.data);
  const generated = await generateInterviewQuestions(profile.data, opportunity.data, assessment);
  return Response.json({ ...generated, language: body?.language || "bilingual" }, { headers: { "cache-control": "no-store" } });
}
