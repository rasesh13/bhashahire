export const isTranscriptionConfigured = () => Boolean(process.env.OPENAI_API_KEY && process.env.OPENAI_TRANSCRIPTION_MODEL);

export async function transcribeAudio(audio: Blob, filename = "recording.webm") {
  if (!isTranscriptionConfigured()) throw new Error("Server transcription is not configured");
  const form = new FormData();
  form.append("file", audio, filename);
  form.append("model", process.env.OPENAI_TRANSCRIPTION_MODEL!);
  const response = await fetch("https://api.openai.com/v1/audio/transcriptions", {
    method: "POST",
    headers: { authorization: `Bearer ${process.env.OPENAI_API_KEY}` },
    body: form,
    signal: AbortSignal.timeout(30_000),
  });
  if (!response.ok) throw new Error(`Transcription provider returned ${response.status}`);
  const result = await response.json() as { text?: unknown };
  if (typeof result.text !== "string" || !result.text.trim()) throw new Error("Transcription provider returned no text");
  return result.text.trim();
}
