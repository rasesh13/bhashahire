import { extractProfile } from "@/lib/backend/profile-extractor";
import { recordMetric } from "@/lib/backend/metrics";
import { rateLimit } from "@/lib/backend/rate-limit";
import { generateClarification } from "@/lib/backend/clarification";
import { getSnapshots } from "@/lib/backend/store";

const noStore = { "cache-control": "no-store" };

export async function POST(request: Request) {
  const client = request.headers.get("x-forwarded-for") || "local";
  if (!rateLimit(`profile:${client}`, 20)) return Response.json({ error: "Too many profile requests. Please wait a minute." }, { status: 429, headers: noStore });
  const body = await request.json().catch(() => ({})) as { transcript?: string };
  const transcript = body.transcript?.trim() || "";
  if (transcript.length < 20 || transcript.length > 12_000) return Response.json({ error: "Transcript must contain between 20 and 12,000 characters." }, { status: 400, headers: noStore });
  try {
    const result = await extractProfile(transcript);
    const { opportunities } = await getSnapshots();
    const clarification = await generateClarification(result.profile, opportunities);
    recordMetric("profile_extractions");
    return Response.json({ ...result, clarification }, { headers: noStore });
  } catch {
    return Response.json({ error: "The transcript could not be converted into a valid profile." }, { status: 500, headers: noStore });
  }
}
