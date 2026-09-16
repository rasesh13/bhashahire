import { getSnapshots } from "@/lib/backend/store";
import { isClaudeConfigured } from "@/lib/ai/anthropic";
import { isTranscriptionConfigured } from "@/lib/backend/transcription";

export async function GET() {
  try {
    const { opportunities, courses } = await getSnapshots();
    return Response.json({ status: "ok", service: "bhashahire-backend", opportunities: opportunities.length, verified_opportunities: opportunities.filter((item) => item.record_kind === "verified").length, demo_opportunities: opportunities.filter((item) => item.record_kind === "demo").length, courses: courses.length, verified_courses: courses.filter((item) => item.record_kind === "verified").length, claude_configured: isClaudeConfigured(), transcription_configured: isTranscriptionConfigured(), voice_recordings_retained: false }, { headers: { "cache-control": "no-store" } });
  } catch (error) {
    return Response.json({ status: "error", error: error instanceof Error ? error.message : "Snapshot load failed" }, { status: 500, headers: { "cache-control": "no-store" } });
  }
}
