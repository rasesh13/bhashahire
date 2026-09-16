import cors from "cors";
import express, { type NextFunction, type Request, type Response } from "express";
import multer from "multer";
import { evaluateInterviewAnswer, generateInterviewQuestions } from "@/lib/backend/interview";
import { assessOpportunity, matchOpportunities } from "@/lib/backend/matching-engine";
import { readMetrics, recordMetric } from "@/lib/backend/metrics";
import { extractProfile } from "@/lib/backend/profile-extractor";
import { rateLimit } from "@/lib/backend/rate-limit";
import { createResumePdf } from "@/lib/backend/resume-pdf";
import { matchesRequestSchema, opportunitySchema, userProfileSchema } from "@/lib/backend/schemas";
import { getSnapshots, importSnapshot } from "@/lib/backend/store";
import { generateClarification } from "@/lib/backend/clarification";
import { isClaudeConfigured } from "@/lib/ai/anthropic";
import { isTranscriptionConfigured, transcribeAudio } from "@/lib/backend/transcription";

const app = express();
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 5_000_000, files: 1 } });
const port = Number(process.env.PORT || 4000);
const configuredOrigins = (process.env.FRONTEND_ORIGIN || "http://localhost:5173")
  .split(",")
  .map((origin) => origin.trim().replace(/\/$/, ""))
  .filter(Boolean);

app.set("trust proxy", 1);
app.disable("x-powered-by");
app.use(cors({
  origin(origin, callback) {
    if (!origin || configuredOrigins.includes(origin) || /^https:\/\/[a-z0-9-]+\.vercel\.app$/i.test(origin)) callback(null, true);
    else callback(new Error("Origin not allowed"));
  },
  methods: ["GET", "POST"],
  allowedHeaders: ["content-type", "x-admin-api-key"],
}));
app.use(express.json({ limit: "1mb" }));

app.get("/", (_request, response) => response.json({ service: "BhashaHire backend", health: "/api/health" }));

app.get("/api/health", async (_request, response, next) => {
  try {
    const { opportunities, courses } = await getSnapshots();
    response.set("cache-control", "no-store").json({ status: "ok", service: "bhashahire-backend", opportunities: opportunities.length, verified_opportunities: opportunities.filter((item) => item.record_kind === "verified").length, demo_opportunities: opportunities.filter((item) => item.record_kind === "demo").length, courses: courses.length, verified_courses: courses.filter((item) => item.record_kind === "verified").length, claude_configured: isClaudeConfigured(), transcription_configured: isTranscriptionConfigured(), voice_recordings_retained: false });
  } catch (error) { next(error); }
});

app.post("/api/profile/extract", async (request, response, next) => {
  if (!rateLimit(`profile:${request.ip}`, 20)) return response.status(429).json({ error: "Too many profile requests. Please wait a minute." });
  const transcript = typeof request.body?.transcript === "string" ? request.body.transcript.trim() : "";
  if (transcript.length < 20 || transcript.length > 12_000) return response.status(400).json({ error: "Transcript must contain between 20 and 12,000 characters." });
  try {
    const result = await extractProfile(transcript);
    const { opportunities } = await getSnapshots();
    const clarification = await generateClarification(result.profile, opportunities);
    recordMetric("profile_extractions");
    response.set("cache-control", "no-store").json({ ...result, clarification });
  } catch (error) { next(error); }
});

app.post("/api/matches", async (request, response, next) => {
  if (!rateLimit(`matches:${request.ip}`, 40)) return response.status(429).json({ error: "Too many match requests. Please wait a minute." });
  const parsed = matchesRequestSchema.safeParse(request.body);
  if (!parsed.success) return response.status(400).json({ error: "Invalid profile or match options", details: parsed.error.flatten() });
  try {
    const snapshots = await getSnapshots();
    const matches = matchOpportunities(parsed.data.profile, snapshots.opportunities, snapshots.courses, parsed.data.options);
    recordMetric("match_requests");
    recordMetric("matches_returned", matches.length);
    response.set("cache-control", "no-store").json({ matches, snapshot: { opportunities: snapshots.opportunities.length, verified_opportunities: snapshots.opportunities.filter((item) => item.record_kind === "verified").length, demo_opportunities: snapshots.opportunities.filter((item) => item.record_kind === "demo").length, courses: snapshots.courses.length, date: snapshots.opportunities[0]?.snapshot_date } });
  } catch (error) { next(error); }
});

app.post("/api/resume/generate", async (request, response, next) => {
  const profile = userProfileSchema.safeParse(request.body?.profile);
  const language = request.body?.language || "bilingual";
  if (!profile.success || !["bilingual", "hindi", "english"].includes(language)) return response.status(400).json({ error: "A valid profile and language are required" });
  try {
    const pdf = await createResumePdf(profile.data, language as "bilingual" | "hindi" | "english");
    const filename = `${(profile.data.name || "candidate").replace(/[^a-z0-9]+/gi, "-").toLowerCase()}-resume.pdf`;
    response.set({ "content-type": "application/pdf", "content-disposition": `attachment; filename="${filename}"`, "cache-control": "no-store" }).send(Buffer.from(pdf));
  } catch (error) { next(error); }
});

app.post("/api/interview/generate", async (request, response, next) => {
  if (!rateLimit(`interview:${request.ip}`, 30)) return response.status(429).json({ error: "Too many interview requests. Please wait a minute." });
  const profile = userProfileSchema.safeParse(request.body?.profile);
  const opportunity = opportunitySchema.safeParse(request.body?.opportunity);
  if (!profile.success || !opportunity.success) return response.status(400).json({ error: "A valid profile and opportunity are required" });
  try {
    const generated = await generateInterviewQuestions(profile.data, opportunity.data, assessOpportunity(profile.data, opportunity.data));
    response.set("cache-control", "no-store").json({ ...generated, language: request.body?.language || "bilingual" });
  } catch (error) { next(error); }
});

app.post("/api/interview/evaluate", async (request, response, next) => {
  if (!rateLimit(`evaluation:${request.ip}`, 30)) return response.status(429).json({ error: "Too many evaluation requests. Please wait a minute." });
  const profile = userProfileSchema.safeParse(request.body?.profile);
  const opportunity = opportunitySchema.safeParse(request.body?.opportunity);
  const question = typeof request.body?.question === "string" ? request.body.question.trim() : "";
  const candidateAnswer = typeof request.body?.candidateAnswer === "string" ? request.body.candidateAnswer.trim() : "";
  if (!profile.success || !opportunity.success || question.length < 5 || question.length > 1000 || candidateAnswer.length < 2 || candidateAnswer.length > 4000) return response.status(400).json({ error: "A valid profile, opportunity, question and answer are required" });
  try {
    response.set("cache-control", "no-store").json(await evaluateInterviewAnswer(profile.data, opportunity.data, question, candidateAnswer));
  } catch (error) { next(error); }
});

app.post("/api/transcribe", upload.single("file"), async (request, response) => {
  if (!rateLimit(`transcribe:${request.ip}`, 12)) return response.status(429).json({ error: "Too many transcription requests. Please wait a minute." });
  if (!isTranscriptionConfigured()) return response.status(503).json({ error: "Server transcription is not configured. You can type the transcript instead." });
  const allowedTypes = new Set(["audio/webm", "audio/mp4", "audio/mpeg", "audio/wav", "audio/x-wav", "audio/ogg"]);
  if (!request.file || !allowedTypes.has(request.file.mimetype.split(";")[0])) return response.status(400).json({ error: "Upload one supported audio file smaller than 5 MB." });
  try {
    const bytes = request.file.buffer.buffer.slice(request.file.buffer.byteOffset, request.file.buffer.byteOffset + request.file.buffer.byteLength) as ArrayBuffer;
    const text = await transcribeAudio(new Blob([bytes], { type: request.file.mimetype }), request.file.originalname || "recording.webm");
    response.set("cache-control", "no-store").json({ text, provider: "openai", retained: false });
  } catch {
    response.status(502).json({ error: "Audio could not be transcribed. You can type the transcript instead." });
  }
});

function requireAdmin(request: Request, response: Response, next: NextFunction) {
  if (!process.env.ADMIN_API_KEY || request.header("x-admin-api-key") !== process.env.ADMIN_API_KEY) return response.status(401).json({ error: "A valid admin API key is required" });
  next();
}

app.post("/api/admin/import-csv", requireAdmin, upload.single("file"), async (request, response) => {
  const type = request.body?.type;
  if (!request.file || (type !== "opportunities" && type !== "courses")) return response.status(400).json({ error: "Upload a CSV file and choose opportunities or courses" });
  if (!/\.csv$/i.test(request.file.originalname) || !["text/csv", "application/csv", "application/vnd.ms-excel", "text/plain"].includes(request.file.mimetype)) return response.status(400).json({ error: "Only CSV files are accepted" });
  try {
    const rows = await importSnapshot(type, request.file.buffer.toString("utf8"));
    recordMetric("csv_imports");
    response.json({ status: "ok", rows_imported: rows, type });
  } catch (error) {
    response.status(400).json({ error: error instanceof Error ? error.message : "CSV validation failed" });
  }
});

app.get("/api/admin/metrics", requireAdmin, (_request, response) => response.json({ metrics: readMetrics() }));

app.use((error: unknown, _request: Request, response: Response, next: NextFunction) => {
  void next;
  console.error("[backend_error]", error instanceof Error ? error.message : "unknown error");
  response.status(500).json({ error: "The backend could not complete this request." });
});

app.listen(port, "0.0.0.0", () => {
  console.log(`[bhashahire_backend] listening on ${port}`);
});
