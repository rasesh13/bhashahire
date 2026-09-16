import { courses, opportunities } from "@/data/opportunities";
import { backendToProduct, candidateToUserProfile } from "@/lib/backend-client";
import { matchOpportunities } from "@/lib/backend/matching-engine";
import type { Course as BackendCourse, Opportunity as BackendOpportunity } from "@/lib/backend/types";
import type { CandidateProfile, Opportunity } from "@/lib/product-types";

function productOpportunity(item: Opportunity): BackendOpportunity {
  const education = item.requirements.filter((rule) => rule.type === "education").map((rule) => rule.minEducationLevel && rule.minEducationLevel >= 16 ? "Graduate" : rule.minEducationLevel && rule.minEducationLevel >= 14 ? "Diploma" : rule.minEducationLevel && rule.minEducationLevel >= 13 ? "ITI" : rule.minEducationLevel && rule.minEducationLevel >= 12 ? "12th" : "10th");
  const certification = item.requirements.filter((rule) => rule.type === "certification").map((rule) => rule.requiredCertification || "").filter(Boolean);
  return {
    portal: "DEMO",
    source_listing_id: item.sourceRowId,
    source_id_kind: "demo",
    source_url: item.sourceUrl || "https://github.com/rasesh13/bhashahire/tree/main/data/snapshots",
    record_kind: "demo",
    title: item.title,
    employer: item.organisation,
    opportunity_type: item.type === "job" ? "Job" : "Apprenticeship",
    city: item.location.split(",")[0],
    state: "Madhya Pradesh",
    education_required: education,
    trades_required: certification,
    certifications_required: certification,
    skills_required: item.requirements.filter((rule) => rule.type === "skill").map((rule) => rule.skill || "").filter(Boolean),
    min_experience_months: Math.max(0, ...item.requirements.filter((rule) => rule.type === "experience").map((rule) => rule.minExperienceMonths || 0)),
    shifts_required: [],
    other_mandatory_conditions: [],
    stipend_or_salary: item.compensation,
    eligibility_raw: item.requirements.map((rule) => rule.formal).join(" "),
    snapshot_date: item.snapshotDate || "2026-09-15",
    is_active_in_snapshot: true,
  };
}

const fallbackCourses: BackendCourse[] = courses.map((course) => ({
  course_id: course.sourceRowId,
  course_name: course.title,
  provider: course.provider,
  city: course.location.split(",").at(-1)?.trim() || course.location,
  state: "Madhya Pradesh",
  qualification_targeted: [course.closesGap],
  skills_covered: [course.closesGap],
  duration_weeks: Number(course.duration.match(/\d+/)?.[0] || 0),
  contact_info: "See source",
  source_url: course.sourceUrl || "https://github.com/rasesh13/bhashahire/tree/main/data/snapshots",
  snapshot_date: course.snapshotDate || "2026-09-15",
  record_kind: course.recordKind || "demo",
}));

export function getMatches(candidate: CandidateProfile) {
  return matchOpportunities(candidateToUserProfile(candidate), opportunities.map(productOpportunity), fallbackCourses, { max_results: 12 }).map(backendToProduct);
}

export function assessOpportunity(candidate: CandidateProfile, opportunity: Opportunity) {
  return matchOpportunities(candidateToUserProfile(candidate), [productOpportunity(opportunity)], fallbackCourses, { max_results: 1 }).map(backendToProduct)[0];
}
