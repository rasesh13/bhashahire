import { z } from "zod";

const educationSchema = z.object({
  level: z.enum(["10th", "12th", "ITI", "Diploma", "Graduate", "Other"]),
  trade_or_stream: z.string().trim().min(1).optional(),
  year: z.number().int().min(1950).max(2100).optional(),
}).strict();

const skillEvidenceSchema = z.object({
  name: z.string().trim().min(1),
  evidence: z.string().trim().min(1),
  confidence: z.enum(["high", "medium", "low"]),
  source: z.enum(["transcript", "clarification", "candidate"]).default("transcript"),
}).strict();

export const userProfileSchema = z.object({
  name: z.string().trim().min(1).optional(),
  age: z.number().int().min(14).max(100).optional(),
  location_city: z.string().trim().min(1).optional(),
  location_state: z.string().trim().min(1).optional(),
  education: z.array(educationSchema).default([]),
  certifications: z.array(z.object({ name: z.string().trim().min(1), issuing_body: z.string().trim().min(1).optional(), year: z.number().int().min(1950).max(2100).optional() }).strict()).default([]),
  skills: z.array(z.string().trim().min(1)).default([]),
  skill_evidence: z.array(skillEvidenceSchema).default([]),
  practical_experience: z.array(z.object({ description: z.string().trim().min(1), duration_months: z.number().int().nonnegative().optional(), source: z.enum(["transcript", "clarification", "candidate"]).default("transcript") }).strict()).default([]),
  work_experience: z.array(z.object({ role: z.string().trim().min(1).optional(), sector: z.string().trim().min(1).optional(), duration_months: z.number().int().nonnegative(), description: z.string().trim().min(1).optional() }).strict()).default([]),
  languages: z.array(z.string().trim().min(1)).default([]),
  availability: z.object({
    shift_preference: z.enum(["Morning", "Evening", "Night", "Rotational", "Any"]).optional(),
    can_travel: z.boolean().optional(),
    max_commute_km: z.number().nonnegative().optional(),
    start_date: z.string().trim().min(1).optional(),
  }).strict().default({}),
  constraints: z.object({ notes: z.string().trim().min(1).optional(), shift_constraints: z.string().trim().min(1).optional(), travel_constraints: z.string().trim().min(1).optional() }).strict().default({}),
  contact: z.object({ phone: z.string().trim().min(1).optional(), whatsapp: z.string().trim().min(1).optional(), email: z.string().email().optional() }).strict().optional(),
  uncertain_fields: z.array(z.string().trim().min(1)).default([]),
  confirmed_absent: z.array(z.string().trim().min(1)).default([]),
}).strict();

export const matchesRequestSchema = z.object({
  profile: userProfileSchema,
  options: z.object({ max_results: z.number().int().min(1).max(30).default(10), city_preference: z.string().optional(), state_preference: z.string().optional() }).default({ max_results: 10 }),
});

export const opportunitySchema = z.object({
  portal: z.enum(["NCS", "NAPS", "NATS", "OFFICIAL_NOTICE", "DEMO"]),
  source_listing_id: z.string().trim().min(1),
  source_id_kind: z.enum(["listing", "advertisement_trade", "snapshot_row", "demo"]),
  source_url: z.string().url(),
  record_kind: z.enum(["verified", "demo"]),
  snapshot_date: z.string().trim().min(1),
  is_active_in_snapshot: z.boolean(),
  posted_on: z.string().trim().min(1).optional(),
  closing_on: z.string().trim().min(1).optional(),
  title: z.string().trim().min(1),
  employer: z.string().trim().min(1),
  city: z.string().trim().min(1),
  state: z.string().trim().min(1),
  opportunity_type: z.enum(["Job", "Apprenticeship"]),
  education_required: z.array(z.string().trim().min(1)),
  trades_required: z.array(z.string().trim().min(1)),
  certifications_required: z.array(z.string().trim().min(1)),
  skills_required: z.array(z.string().trim().min(1)),
  min_experience_months: z.number().int().nonnegative(),
  age_min: z.number().int().min(14).max(100).optional(),
  age_max: z.number().int().min(14).max(100).optional(),
  travel_required: z.boolean().optional(),
  shifts_required: z.array(z.string().trim().min(1)),
  start_by: z.string().trim().min(1).optional(),
  other_mandatory_conditions: z.array(z.string().trim().min(1)),
  stipend_or_salary: z.string().trim().min(1),
  eligibility_raw: z.string().trim().min(1),
}).strict().refine((value) => value.age_min === undefined || value.age_max === undefined || value.age_min <= value.age_max, { message: "age_min cannot exceed age_max" });

export const interviewEvaluationSchema = z.object({
  strengths: z.array(z.string().trim().min(1)).max(5),
  strengths_hi: z.array(z.string().trim().min(1)).max(5),
  missing_points: z.array(z.string().trim().min(1)).max(5),
  missing_points_hi: z.array(z.string().trim().min(1)).max(5),
  safety_issue: z.string().trim().min(1).optional(),
  safety_issue_hi: z.string().trim().min(1).optional(),
  concise_feedback: z.string().trim().min(1),
  concise_feedback_hi: z.string().trim().min(1),
  improved_answer: z.string().trim().min(1),
  improved_answer_hi: z.string().trim().min(1),
  score: z.number().int().min(0).max(100).optional(),
}).strict();
