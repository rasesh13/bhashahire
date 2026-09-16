export type EducationLevel = "10th" | "12th" | "ITI" | "Diploma" | "Graduate" | "Other";
export type EvidenceConfidence = "high" | "medium" | "low";
export type RequirementStatus = "met" | "missing" | "unknown";
export type EligibilityOutcome = "eligible" | "not_eligible" | "needs_confirmation";

export interface SkillEvidence {
  name: string;
  evidence: string;
  confidence: EvidenceConfidence;
  source: "transcript" | "clarification" | "candidate";
}

export interface UserProfile {
  name?: string;
  age?: number;
  location_city?: string;
  location_state?: string;
  education: { level: EducationLevel; trade_or_stream?: string; year?: number }[];
  certifications: { name: string; issuing_body?: string; year?: number }[];
  skills: string[];
  skill_evidence: SkillEvidence[];
  practical_experience: { description: string; duration_months?: number; source: "transcript" | "clarification" | "candidate" }[];
  work_experience: { role?: string; sector?: string; duration_months: number; description?: string }[];
  languages: string[];
  availability: {
    shift_preference?: "Morning" | "Evening" | "Night" | "Rotational" | "Any";
    can_travel?: boolean;
    max_commute_km?: number;
    start_date?: string;
  };
  constraints: { notes?: string; shift_constraints?: string; travel_constraints?: string };
  contact?: { phone?: string; whatsapp?: string; email?: string };
  uncertain_fields: string[];
  confirmed_absent: string[];
}

export interface Opportunity {
  portal: "NCS" | "NAPS" | "NATS" | "OFFICIAL_NOTICE" | "DEMO";
  source_listing_id: string;
  source_id_kind: "listing" | "advertisement_trade" | "snapshot_row" | "demo";
  source_url: string;
  record_kind: "verified" | "demo";
  title: string;
  employer: string;
  opportunity_type: "Job" | "Apprenticeship";
  city: string;
  state: string;
  education_required: string[];
  trades_required: string[];
  certifications_required: string[];
  skills_required: string[];
  min_experience_months: number;
  age_min?: number;
  age_max?: number;
  travel_required?: boolean;
  shifts_required: string[];
  start_by?: string;
  other_mandatory_conditions: string[];
  stipend_or_salary: string;
  eligibility_raw: string;
  posted_on?: string;
  closing_on?: string;
  snapshot_date: string;
  is_active_in_snapshot: boolean;
}

export interface Course {
  course_id: string;
  course_name: string;
  provider: string;
  city: string;
  state: string;
  qualification_targeted: string[];
  skills_covered: string[];
  duration_weeks: number;
  fees_inr?: number;
  contact_info: string;
  source_url: string;
  snapshot_date: string;
  record_kind: "verified" | "demo";
}

export interface AssessedRequirement {
  id: string;
  type: "education" | "trade" | "certification" | "experience" | "age" | "skill" | "location" | "travel" | "shift" | "start" | "other";
  mandatory: true;
  status: RequirementStatus;
  expected: string;
  observed: string;
  reason: string;
  raw: string;
}

export interface MatchResult {
  opportunity: Opportunity;
  outcome: EligibilityOutcome;
  eligible: boolean;
  score: number;
  requirements: AssessedRequirement[];
  why_matched: string[];
  why_might_not_match: string[];
  requirements_to_check: string[];
  gap_courses: { course: Course; gap_addressed: string }[];
  source: { portal: string; listing_id: string; id_kind: Opportunity["source_id_kind"]; snapshot_date: string; url: string; record_kind: Opportunity["record_kind"] };
}

export interface ClarificationQuestion {
  field: "age" | "certification" | "skill" | "travel" | "shift" | "start" | "experience";
  question: string;
  question_hi: string;
  options: { label: string; label_hi: string; value: string }[];
  source: "claude" | "deterministic";
}

export interface InterviewQuestion {
  id: string;
  question: string;
  question_hi: string;
  model_answer: string;
  model_answer_hi: string;
  checking: string;
  checking_hi: string;
  tip: string;
  tip_hi: string;
}

export interface InterviewEvaluation {
  strengths: string[];
  strengths_hi: string[];
  missing_points: string[];
  missing_points_hi: string[];
  safety_issue?: string;
  safety_issue_hi?: string;
  concise_feedback: string;
  concise_feedback_hi: string;
  improved_answer: string;
  improved_answer_hi: string;
  score?: number;
}
