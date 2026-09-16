import { evaluateInterviewAnswer } from "@/lib/backend/interview";
import { opportunitySchema, userProfileSchema } from "@/lib/backend/schemas";
import { rateLimit } from "@/lib/backend/rate-limit";

export async function POST(request: Request) {
  if (!rateLimit(`evaluation:${request.headers.get("x-forwarded-for") || "local"}`, 30)) return Response.json({ error: "Too many evaluation requests. Please wait a minute." }, { status: 429 });
  const body = await request.json().catch(() => null) as { profile?: unknown; opportunity?: unknown; question?: unknown; candidateAnswer?: unknown } | null;
  const profile = userProfileSchema.safeParse(body?.profile);
  const opportunity = opportunitySchema.safeParse(body?.opportunity);
  const question = typeof body?.question === "string" ? body.question.trim() : "";
  const candidateAnswer = typeof body?.candidateAnswer === "string" ? body.candidateAnswer.trim() : "";
  if (!profile.success || !opportunity.success || question.length < 5 || question.length > 1000 || candidateAnswer.length < 2 || candidateAnswer.length > 4000) {
    return Response.json({ error: "A valid profile, opportunity, question and answer are required" }, { status: 400, headers: { "cache-control": "no-store" } });
  }
  const evaluated = await evaluateInterviewAnswer(profile.data, opportunity.data, question, candidateAnswer);
  return Response.json(evaluated, { headers: { "cache-control": "no-store" } });
}
