import { describe, expect, it } from "vitest";
import { z } from "zod";
import { demoCandidates } from "@/data/candidates";
import { candidateToUserProfile, extractedToCandidate } from "@/lib/backend-client";
import { parseClaudeJson } from "@/lib/ai/anthropic";
import { parseCsv } from "@/lib/backend/csv";
import { deterministicExtract } from "@/lib/backend/profile-extractor";
import { assessOpportunity, matchOpportunities } from "@/lib/backend/matching-engine";
import { createResumePdf } from "@/lib/backend/resume-pdf";
import { deterministicInterviewEvaluation, deterministicInterviewQuestions } from "@/lib/backend/interview";
import { getSnapshots } from "@/lib/backend/store";
import type { UserProfile } from "@/lib/backend/types";

describe("bounded snapshot and canonical matching", () => {
  it("loads the reviewed verified and demo snapshot separately", async () => {
    const snapshots = await getSnapshots();
    expect(snapshots.opportunities).toHaveLength(28);
    expect(snapshots.opportunities.filter((item) => item.record_kind === "verified")).toHaveLength(20);
    expect(snapshots.opportunities.filter((item) => item.record_kind === "demo")).toHaveLength(8);
    expect(snapshots.courses.filter((item) => item.record_kind === "verified")).toHaveLength(10);
    expect(snapshots.opportunities.every((item) => item.source_url.startsWith("https://"))).toBe(true);
  });

  it("marks all hard requirements met only when evidence exists", async () => {
    const snapshots = await getSnapshots();
    const profile = candidateToUserProfile(demoCandidates[0]);
    const opportunity = snapshots.opportunities.find((item) => item.source_listing_id === "DEMO-BPL-ELECTRICAL-01")!;
    const result = assessOpportunity(profile, opportunity);
    expect(result.outcome).toBe("eligible");
    expect(result.requirements.every((item) => item.status === "met")).toBe(true);
    expect(result.source.id_kind).toBe("demo");
  });

  it("never converts unknown evidence into eligibility", async () => {
    const snapshots = await getSnapshots();
    const original = candidateToUserProfile(demoCandidates[0]);
    const profile: UserProfile = { ...original, age: undefined };
    const opportunity = snapshots.opportunities.find((item) => item.source_listing_id === "DEMO-BPL-ELECTRICAL-01")!;
    const result = assessOpportunity(profile, opportunity);
    expect(result.outcome).toBe("needs_confirmation");
    expect(result.eligible).toBe(false);
    expect(result.requirements.find((item) => item.type === "age")?.status).toBe("unknown");
  });

  it("does not match an NCVT Electrician certificate to a Fitter notice or treat a closed notice as open", async () => {
    const snapshots = await getSnapshots();
    const profile = { ...candidateToUserProfile(demoCandidates[0]), availability: { ...candidateToUserProfile(demoCandidates[0]).availability, can_travel: true } };
    const fitter = snapshots.opportunities.find((item) => item.source_listing_id === "DRDL-ITI-2026-27-FITTER")!;
    const result = assessOpportunity(profile, fitter);
    expect(result.requirements.find((item) => item.type === "certification")?.status).toBe("missing");
    expect(result.requirements.some((item) => item.expected.includes("Notice closed") && item.status === "missing")).toBe(true);
    expect(result.eligible).toBe(false);
  });

  it("keeps relevance independent from protected extra properties", async () => {
    const snapshots = await getSnapshots();
    const profile = candidateToUserProfile(demoCandidates[2]);
    const altered = { ...profile, caste: "ignored", religion: "ignored", gender: "ignored" } as UserProfile;
    const baseline = matchOpportunities(profile, snapshots.opportunities, snapshots.courses, { max_results: 28 });
    const changed = matchOpportunities(altered, snapshots.opportunities, snapshots.courses, { max_results: 28 });
    expect(changed.map(({ opportunity, outcome, score }) => [opportunity.source_listing_id, outcome, score])).toEqual(baseline.map(({ opportunity, outcome, score }) => [opportunity.source_listing_id, outcome, score]));
  });
});

describe("real profile, interview, and resume flow", () => {
  it("builds a fresh profile instead of opening Rahul", () => {
    const transcript = "Mera naam Sunita hai. Maine Bhopal mein 12th kiya hai aur Excel par attendance data entry ki hai.";
    const extracted = deterministicExtract(transcript);
    const candidate = extractedToCandidate(extracted, transcript);
    expect(candidate.name).toBe("Sunita");
    expect(candidate.name).not.toBe("Rahul Verma");
    expect(candidate.skills.map((item) => item.name)).toContain("MS Excel");
    expect(candidate.skills[0]?.evidence).toContain("Excel");
  });

  it("creates exactly five bilingual questions and bilingual content feedback", async () => {
    const snapshots = await getSnapshots();
    const profile = candidateToUserProfile(demoCandidates[0]);
    const opportunity = snapshots.opportunities.find((item) => item.source_listing_id === "DEMO-BPL-ELECTRICAL-01")!;
    const questions = deterministicInterviewQuestions(profile, opportunity);
    expect(questions).toHaveLength(5);
    expect(questions.every((item) => item.question && item.question_hi && item.model_answer && item.model_answer_hi && item.tip && item.tip_hi)).toBe(true);
    const evaluation = deterministicInterviewEvaluation(opportunity, questions[1].question, "I used residential wiring at home and switched off the mains before checking the circuit.");
    expect(evaluation.concise_feedback).toBeTruthy();
    expect(evaluation.concise_feedback_hi).toMatch(/[\u0900-\u097f]/u);
    expect(evaluation.improved_answer).toContain("residential wiring");
  });

  it("produces a one-page PDF from only the supplied bilingual profile", async () => {
    const bytes = await createResumePdf(candidateToUserProfile(demoCandidates[0]), "bilingual");
    expect(new TextDecoder().decode(bytes.slice(0, 4))).toBe("%PDF");
    expect(bytes.byteLength).toBeGreaterThan(10_000);
  });
});

describe("strict failure behavior", () => {
  it("rejects malformed CSV rows and unterminated quotes", () => {
    expect(() => parseCsv("a,b\n1")).toThrow(/columns/u);
    expect(() => parseCsv('a,b\n"open,2')).toThrow(/unterminated/u);
  });

  it("rejects malformed Claude output instead of accepting prose", () => {
    expect(() => parseClaudeJson("looks good", z.object({ ok: z.boolean() }))).toThrow(/JSON object/u);
    expect(() => parseClaudeJson('{"ok":"yes"}', z.object({ ok: z.boolean() }))).toThrow();
  });
});
