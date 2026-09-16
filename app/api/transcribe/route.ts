import { rateLimit } from "@/lib/backend/rate-limit";
import { isTranscriptionConfigured, transcribeAudio } from "@/lib/backend/transcription";

const allowedTypes = new Set(["audio/webm", "audio/mp4", "audio/mpeg", "audio/wav", "audio/x-wav", "audio/ogg"]);

export async function POST(request: Request) {
  if (!rateLimit(`transcribe:${request.headers.get("x-forwarded-for") || "local"}`, 12)) return Response.json({ error: "Too many transcription requests. Please wait a minute." }, { status: 429 });
  if (!isTranscriptionConfigured()) return Response.json({ error: "Server transcription is not configured. You can still review and type your transcript." }, { status: 503, headers: { "cache-control": "no-store" } });
  const form = await request.formData().catch(() => null);
  const file = form?.get("file");
  if (!(file instanceof File) || file.size < 1 || file.size > 8_000_000 || !allowedTypes.has(file.type.split(";")[0])) {
    return Response.json({ error: "Upload one supported audio file smaller than 8 MB." }, { status: 400, headers: { "cache-control": "no-store" } });
  }
  try {
    const text = await transcribeAudio(file, file.name || "recording.webm");
    return Response.json({ text, provider: "openai", retained: false }, { headers: { "cache-control": "no-store" } });
  } catch {
    return Response.json({ error: "Audio could not be transcribed. You can type the transcript instead." }, { status: 502, headers: { "cache-control": "no-store" } });
  }
}
