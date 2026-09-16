import type { AssessedRequirement, Course, MatchResult, Opportunity, RequirementStatus, UserProfile } from "@/lib/backend/types";

const educationRank: Record<string, number> = { "10th": 1, "12th": 2, ITI: 3, Diploma: 4, Graduate: 5, Other: 0 };
const normal = (value = "") => value.toLowerCase().replace(/[^a-z0-9\u0900-\u097f]+/g, " ").trim();
const overlaps = (left: string, right: string) => {
  const a = normal(left);
  const b = normal(right);
  return Boolean(a && b && (a.includes(b) || b.includes(a)));
};

const certificateMatches = (candidate: string, required: string) => {
  const actual = new Set(normal(candidate).split(" "));
  const expected = normal(required).split(" ").filter(Boolean);
  return expected.length > 0 && expected.every((token) => actual.has(token));
};

const req = (opportunity: Opportunity, index: number, type: AssessedRequirement["type"], status: RequirementStatus, expected: string, observed: string, reason: string): AssessedRequirement => ({
  id: `${opportunity.source_listing_id}-${type}-${index}`,
  type,
  mandatory: true,
  status,
  expected,
  observed,
  reason,
  raw: opportunity.eligibility_raw,
});

const hasConfirmedAbsence = (profile: UserProfile, field: string) => profile.confirmed_absent.some((item) => normal(item) === normal(field));
const bestEducation = (profile: UserProfile) => Math.max(0, ...profile.education.map((item) => educationRank[item.level] ?? 0));
const profileTrades = (profile: UserProfile) => [
  ...profile.education.map((item) => item.trade_or_stream || ""),
  ...profile.certifications.map((item) => item.name),
].filter(Boolean);

function relevantExperience(profile: UserProfile, opportunity: Opportunity) {
  const terms = [opportunity.title, ...opportunity.skills_required, ...opportunity.trades_required];
  return profile.work_experience
    .filter((experience) => terms.some((term) => overlaps(`${experience.role || ""} ${experience.sector || ""} ${experience.description || ""}`, term)))
    .reduce((sum, item) => sum + item.duration_months, 0);
}

export function assessOpportunity(profile: UserProfile, opportunity: Opportunity): MatchResult {
  const requirements: AssessedRequirement[] = [];
  const userEducation = bestEducation(profile);
  const certifications = profile.certifications.map((item) => `${item.name} ${item.issuing_body || ""}`);
  const trades = profileTrades(profile);
  const formalMonths = relevantExperience(profile, opportunity);
  let index = 0;

  if (opportunity.education_required.length) {
    const requiredRank = Math.min(...opportunity.education_required.map((item) => educationRank[item] ?? 99));
    const status: RequirementStatus = profile.education.length ? (userEducation >= requiredRank ? "met" : "missing") : "unknown";
    requirements.push(req(opportunity, index++, "education", status, opportunity.education_required.join(" or "), profile.education.map((item) => item.level).join(", ") || "Not provided", status === "met" ? "Recorded education meets the minimum." : status === "missing" ? "Recorded education is below the stated minimum." : "Education was not confirmed."));
  }

  if (opportunity.trades_required.length) {
    const status: RequirementStatus = trades.length ? (opportunity.trades_required.some((required) => trades.some((item) => overlaps(item, required))) ? "met" : "missing") : "unknown";
    requirements.push(req(opportunity, index++, "trade", status, opportunity.trades_required.join(" or "), trades.join(", ") || "Not provided", status === "met" ? "The recorded trade matches." : status === "missing" ? "The recorded trade does not match." : "Trade was not confirmed."));
  }

  for (const required of opportunity.certifications_required) {
    const met = certifications.some((item) => certificateMatches(item, required));
    const status: RequirementStatus = met ? "met" : (profile.certifications.length || hasConfirmedAbsence(profile, "certification") ? "missing" : "unknown");
    requirements.push(req(opportunity, index++, "certification", status, required, certifications.join(", ") || "Not provided", met ? "A matching certificate is recorded." : status === "missing" ? "The required certificate is not in the confirmed profile." : "Certificate evidence was not confirmed."));
  }

  if (opportunity.min_experience_months > 0) {
    const status: RequirementStatus = formalMonths >= opportunity.min_experience_months ? "met" : (profile.work_experience.length || hasConfirmedAbsence(profile, "formal_experience") ? "missing" : "unknown");
    requirements.push(req(opportunity, index++, "experience", status, `${opportunity.min_experience_months} months of relevant formal/documented experience`, `${formalMonths} documented months`, status === "met" ? "Documented relevant experience meets the minimum." : status === "missing" ? "Practical or informal exposure is not counted as formal experience." : "Formal experience duration was not confirmed."));
  } else {
    requirements.push(req(opportunity, index++, "experience", "met", "No prior formal experience required", `${formalMonths} documented months`, "Freshers are accepted by this rule."));
  }

  for (const required of opportunity.skills_required) {
    const evidence = profile.skill_evidence.find((item) => overlaps(item.name, required));
    const met = Boolean(evidence || profile.skills.some((skill) => overlaps(skill, required)));
    const missing = hasConfirmedAbsence(profile, `skill:${required}`);
    const status: RequirementStatus = met ? "met" : missing ? "missing" : "unknown";
    requirements.push(req(opportunity, index++, "skill", status, required, evidence?.evidence || "No confirmed evidence", met ? `Skill evidence found${evidence ? `: “${evidence.evidence}”` : "."}` : missing ? "The candidate confirmed they do not have this skill." : "The transcript did not provide enough evidence; this is not treated as a pass."));
  }

  if (opportunity.age_min !== undefined || opportunity.age_max !== undefined) {
    const inRange = profile.age !== undefined && (opportunity.age_min === undefined || profile.age >= opportunity.age_min) && (opportunity.age_max === undefined || profile.age <= opportunity.age_max);
    const status: RequirementStatus = profile.age === undefined ? "unknown" : inRange ? "met" : "missing";
    const expected = `Age ${opportunity.age_min ?? "minimum not stated"}${opportunity.age_max !== undefined ? `–${opportunity.age_max}` : "+"}`;
    requirements.push(req(opportunity, index++, "age", status, expected, profile.age === undefined ? "Not provided" : String(profile.age), status === "met" ? "The provided age is within the stated range." : status === "missing" ? "The provided age is outside the stated range." : "Age is legally relevant for this listing and must be confirmed; it is never inferred or used for relevance ranking."));
  }

  if (opportunity.city) {
    const sameCity = Boolean(profile.location_city && normal(profile.location_city) === normal(opportunity.city));
    const status: RequirementStatus = sameCity ? "met" : profile.location_city ? (profile.availability.can_travel === true ? "met" : profile.availability.can_travel === false ? "missing" : "unknown") : "unknown";
    requirements.push(req(opportunity, index++, "location", status, `${opportunity.city}, ${opportunity.state}`, [profile.location_city, profile.location_state].filter(Boolean).join(", ") || "Not provided", sameCity ? "The candidate is in the job city." : status === "met" ? "The candidate confirmed willingness to travel." : status === "missing" ? "The candidate confirmed they cannot travel to this location." : "Travel or relocation must be confirmed."));
  }

  if (opportunity.travel_required) {
    const status: RequirementStatus = profile.availability.can_travel === true ? "met" : profile.availability.can_travel === false ? "missing" : "unknown";
    requirements.push(req(opportunity, index++, "travel", status, "Travel required", profile.availability.can_travel === undefined ? "Not confirmed" : profile.availability.can_travel ? "Can travel" : "Cannot travel", status === "met" ? "Travel willingness is confirmed." : status === "missing" ? "Travel is required but unavailable." : "Travel willingness must be confirmed."));
  }

  if (opportunity.shifts_required.length) {
    const shift = profile.availability.shift_preference;
    const status: RequirementStatus = !shift ? "unknown" : shift === "Any" || opportunity.shifts_required.includes("Any") || opportunity.shifts_required.some((required) => overlaps(shift, required)) ? "met" : "missing";
    requirements.push(req(opportunity, index++, "shift", status, opportunity.shifts_required.join(" or "), shift || "Not confirmed", status === "met" ? "Shift availability matches." : status === "missing" ? "Confirmed shift constraints do not match." : "Shift availability must be confirmed."));
  }

  if (opportunity.start_by) {
    const start = profile.availability.start_date;
    const startTime = start && start !== "immediate" ? Date.parse(start) : undefined;
    const deadline = Date.parse(opportunity.start_by);
    const status: RequirementStatus = !start ? "unknown" : start === "immediate" || (Number.isFinite(startTime) && Number.isFinite(deadline) && startTime! <= deadline) ? "met" : "missing";
    requirements.push(req(opportunity, index++, "start", status, `Available by ${opportunity.start_by}`, start || "Not confirmed", status === "met" ? "Start availability meets the listing." : status === "missing" ? "The confirmed start date is too late." : "Start availability must be confirmed."));
  }

  for (const condition of opportunity.other_mandatory_conditions) {
    requirements.push(req(opportunity, index++, "other", "unknown", condition, "Not inferred", "This objective listing condition must be confirmed directly. Protected attributes are surfaced when legally stated but never inferred or used for ranking."));
  }

  if (opportunity.closing_on && Date.parse(`${opportunity.closing_on}T23:59:59Z`) < Date.now()) {
    requirements.push(req(opportunity, index++, "other", "missing", `Notice closed on ${opportunity.closing_on}`, "Past closing date", "This dated notice is closed; it is retained for source transparency, not shown as a current opening."));
  }

  const hasMissing = requirements.some((item) => item.status === "missing");
  const hasUnknown = requirements.some((item) => item.status === "unknown");
  const outcome = hasMissing ? "not_eligible" as const : hasUnknown ? "needs_confirmation" as const : "eligible" as const;

  const matchingSkills = opportunity.skills_required.filter((required) => profile.skills.some((skill) => overlaps(skill, required)));
  const city = profile.location_city;
  let score = 40 + Math.min(30, matchingSkills.length * 8);
  if (opportunity.trades_required.some((required) => trades.some((trade) => overlaps(trade, required)))) score += 15;
  if (city && normal(city) === normal(opportunity.city)) score += 10;
  if (bestEducation(profile) >= Math.min(...opportunity.education_required.map((item) => educationRank[item] ?? 99))) score += 5;
  score = Math.max(0, Math.min(100, score));

  const whyMatched = requirements.filter((item) => item.status === "met").map((item) => item.reason).slice(0, 5);
  const whyNot = requirements.filter((item) => item.status === "missing").map((item) => item.reason).slice(0, 5);
  const toCheck = requirements.filter((item) => item.status === "unknown").map((item) => item.reason).slice(0, 5);
  return {
    opportunity,
    outcome,
    eligible: outcome === "eligible",
    score,
    requirements,
    why_matched: whyMatched,
    why_might_not_match: whyNot,
    requirements_to_check: toCheck,
    gap_courses: [],
    source: { portal: opportunity.portal, listing_id: opportunity.source_listing_id, id_kind: opportunity.source_id_kind, snapshot_date: opportunity.snapshot_date, url: opportunity.source_url, record_kind: opportunity.record_kind },
  };
}

export function matchOpportunities(profile: UserProfile, opportunities: Opportunity[], courses: Course[], options: { max_results: number; city_preference?: string; state_preference?: string }): MatchResult[] {
  return opportunities
    .map((opportunity) => {
      const result = assessOpportunity(profile, opportunity);
      const gaps = result.requirements.filter((item) => item.status !== "met" && ["trade", "certification", "skill"].includes(item.type)).map((item) => item.expected);
      result.gap_courses = courses
        .filter((course) => gaps.some((gap) => [...course.skills_covered, ...course.qualification_targeted].some((covered) => overlaps(covered, gap))))
        .sort((a, b) => Number(normal(b.city) === normal(profile.location_city)) - Number(normal(a.city) === normal(profile.location_city)))
        .slice(0, 3)
        .map((course) => ({ course, gap_addressed: gaps.find((gap) => [...course.skills_covered, ...course.qualification_targeted].some((covered) => overlaps(covered, gap))) || "Qualification gap" }));
      return result;
    })
    .filter((item) => item.score >= 20)
    .sort((a, b) => Number(b.outcome === "eligible") - Number(a.outcome === "eligible") || Number(b.outcome === "needs_confirmation") - Number(a.outcome === "needs_confirmation") || b.score - a.score)
    .slice(0, options.max_results);
}
