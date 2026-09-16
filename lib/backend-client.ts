import { confidencePercent } from "@/lib/ai/deterministic";
import { opportunities as demoOpportunities } from "@/data/opportunities";
import type { ClarificationQuestion, MatchResult as BackendMatch, UserProfile } from "@/lib/backend/types";
import type { CandidateProfile, OpportunityMatch } from "@/lib/product-types";
import { apiUrl } from "@/lib/api-url";

const educationRank: Record<string, number> = { "10th": 10, "12th": 12, ITI: 13, Diploma: 14, Graduate: 16, Other: 0 };
const missing = (value: string) => !value || /not provided|unknown/i.test(value);

export function candidateToUserProfile(candidate: CandidateProfile): UserProfile {
  const education: UserProfile["education"] = [];
  if (/10th/i.test(candidate.education)) education.push({ level: "10th" });
  if (/12th/i.test(candidate.education)) education.push({ level: "12th", trade_or_stream: candidate.education.replace(/12th|pass|\(|\)/gi, " ").trim() || undefined });
  if (/iti/i.test(candidate.certification)) education.push({ level: "ITI", trade_or_stream: candidate.trade && !["office"].includes(candidate.trade) ? candidate.trade : undefined });
  else if (/diploma/i.test(candidate.education)) education.push({ level: "Diploma" });
  else if (/graduate|degree/i.test(candidate.education)) education.push({ level: "Graduate" });
  if (!education.length && !missing(candidate.education)) education.push({ level: "Other", trade_or_stream: candidate.education });
  const formal = /formal|documented|paid job|employment/i.test(candidate.experienceLabel);
  const hasPhone = !missing(candidate.phone);
  const hasEmail = !missing(candidate.email) && /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(candidate.email);
  const uncertain = [
    candidate.age === undefined && "age",
    missing(candidate.location) && "location",
    !education.length && "education",
    missing(candidate.certification) && "certification",
    candidate.canTravel === undefined && "travel",
    !candidate.shiftPreference && "shift",
    !candidate.startAvailability && "start_availability",
  ].filter(Boolean) as string[];
  return {
    name: missing(candidate.name) ? undefined : candidate.name,
    age: candidate.age,
    location_city: missing(candidate.location) ? undefined : candidate.location.split(",")[0]?.trim(),
    location_state: missing(candidate.location) ? undefined : candidate.location.split(",").slice(1).join(",").trim() || undefined,
    education,
    certifications: !missing(candidate.certification) ? [{ name: candidate.certification }] : [],
    skills: candidate.skills.map((skill) => skill.name),
    skill_evidence: candidate.skills.map((skill) => ({ name: skill.name, evidence: skill.evidence, confidence: skill.confidence >= 85 ? "high" : skill.confidence >= 68 ? "medium" : "low", source: /clarification/i.test(skill.evidence) ? "clarification" : "transcript" })),
    practical_experience: missing(candidate.practicalExperience) ? [] : [{ description: candidate.practicalExperience, ...(candidate.experienceMonths ? { duration_months: candidate.experienceMonths } : {}), source: "transcript" }],
    work_experience: formal && candidate.experienceMonths > 0 ? [{ role: candidate.preferredRoles[0], duration_months: candidate.experienceMonths, description: candidate.practicalExperience }] : [],
    languages: candidate.languages,
    availability: { shift_preference: candidate.shiftPreference, can_travel: candidate.canTravel, start_date: candidate.startAvailability },
    constraints: {},
    ...(hasPhone || hasEmail ? { contact: { ...(hasPhone ? { phone: candidate.phone } : {}), ...(hasEmail ? { email: candidate.email } : {}) } } : {}),
    uncertain_fields: uncertain,
    confirmed_absent: /fresher/i.test(candidate.experienceLabel) ? ["formal_experience"] : [],
  };
}

function defaultClarification(): CandidateProfile["clarification"] {
  return {
    field: "skill",
    question: "What is one job skill you have personally practised?",
    questionHi: "आपने कौन-सा एक काम का हुनर खुद अभ्यास किया है?",
    options: [{ label: "I will add it while editing", labelHi: "मैं edit करके जोड़ूँगा/जोड़ूँगी", value: "unknown" }],
    source: "deterministic",
  };
}

function toProductClarification(question?: ClarificationQuestion | null): CandidateProfile["clarification"] {
  if (!question) return defaultClarification();
  return { field: question.field, question: question.question, questionHi: question.question_hi, options: question.options.map((item) => ({ label: item.label, labelHi: item.label_hi, value: item.value })), source: question.source };
}

export function extractedToCandidate(profile: UserProfile, transcript: string, clarification?: ClarificationQuestion | null, explicitDemo?: CandidateProfile): CandidateProfile {
  if (explicitDemo) return { ...explicitDemo, transcript, clarification: toProductClarification(clarification) };
  const highest = [...profile.education].sort((a, b) => (educationRank[b.level] || 0) - (educationRank[a.level] || 0))[0];
  const education = profile.education.length ? profile.education.map((item) => `${item.level}${item.trade_or_stream ? ` — ${item.trade_or_stream}` : ""}`).join(" · ") : "Not provided";
  const certification = profile.certifications.map((item) => `${item.name}${item.issuing_body ? ` (${item.issuing_body})` : ""}`).join(" · ") || "Not provided";
  const name = profile.name || "Name not provided";
  const city = profile.location_city;
  const state = profile.location_state;
  const location = [city, state].filter(Boolean).join(", ") || "Location not provided";
  const formalMonths = profile.work_experience.reduce((sum, item) => sum + item.duration_months, 0);
  const practicalMonths = profile.practical_experience.reduce((sum, item) => sum + (item.duration_months || 0), 0);
  const experienceMonths = formalMonths || practicalMonths;
  const tradeText = [highest?.trade_or_stream, certification].join(" ").toLowerCase();
  const trade = /electric/.test(tradeText) ? "electrician" : /fitter/.test(tradeText) ? "fitter" : /copa|computer|office/.test(tradeText) || profile.skills.some((item) => /excel|word|data entry|customer/i.test(item)) ? "office" : undefined;
  const preferredRoles = trade === "electrician" ? ["Electrician Apprentice", "Electrical Technician"] : trade === "fitter" ? ["Fitter Apprentice", "Assembly Trainee"] : trade === "office" ? ["Office Assistant", "Data Entry Operator"] : ["Entry-level opportunities"];
  const summaryBits = [
    education !== "Not provided" ? education : "Education not yet confirmed",
    profile.skills.length ? `skills evidenced: ${profile.skills.join(", ")}` : "skills still to be confirmed",
    city ? `based in ${city}` : "location still to be confirmed",
  ];
  return {
    id: "captured-profile",
    name,
    initials: profile.name ? profile.name.split(" ").map((part) => part[0]).slice(0, 2).join("").toUpperCase() : "?",
    age: profile.age,
    phone: profile.contact?.phone || "Not provided",
    email: profile.contact?.email || "Not provided",
    location,
    district: city || "",
    education,
    educationLevel: highest ? educationRank[highest.level] || 0 : 0,
    certification,
    trade,
    experienceLabel: formalMonths ? `${formalMonths} months documented formal experience` : profile.confirmed_absent.includes("formal_experience") ? "Fresher · no formal experience claimed" : "Formal experience not confirmed",
    experienceMonths,
    practicalExperience: profile.practical_experience.map((item) => item.description).join(" · ") || "Not provided",
    availability: [profile.availability.shift_preference && `${profile.availability.shift_preference} shift`, profile.availability.start_date].filter(Boolean).join(" · ") || "Not provided",
    canTravel: profile.availability.can_travel,
    shiftPreference: profile.availability.shift_preference,
    startAvailability: profile.availability.start_date,
    preferredRoles,
    skills: (profile.skill_evidence.length ? profile.skill_evidence : profile.skills.map((skill) => ({ name: skill, evidence: "Evidence not yet confirmed", confidence: "low" as const, source: "transcript" as const }))).map((skill) => ({ name: skill.name, evidence: skill.evidence, confidence: confidencePercent(skill.confidence) })),
    languages: profile.languages,
    transcript,
    summary: `${summaryBits.join("; ")}. No qualification or employment has been added beyond the confirmed profile.`,
    clarification: toProductClarification(clarification),
  };
}

export function backendToProduct(match: BackendMatch): OpportunityMatch {
  const known = demoOpportunities.find((item) => item.sourceRowId === match.opportunity.source_listing_id || item.title.toLowerCase() === match.opportunity.title.toLowerCase());
  const requirements = match.requirements.map((item) => ({
    id: item.id,
    formal: item.raw,
    simple: item.expected,
    simpleHi: item.expected,
    type: item.type,
    status: item.status,
    reason: item.reason,
  }));
  const opportunity = known ? {
    ...known,
    sourceName: match.opportunity.portal,
    sourceRowId: match.opportunity.source_listing_id,
    sourceIdKind: match.opportunity.source_id_kind,
    sourceUrl: match.opportunity.source_url,
    snapshotDate: match.opportunity.snapshot_date,
    recordKind: match.opportunity.record_kind,
    backendOpportunity: match.opportunity,
  } : {
    id: match.opportunity.source_listing_id,
    title: match.opportunity.title,
    titleHi: match.opportunity.title,
    organisation: match.opportunity.employer,
    location: [match.opportunity.city, match.opportunity.state].filter(Boolean).join(", "),
    type: match.opportunity.opportunity_type === "Job" ? "job" as const : "apprenticeship" as const,
    workMode: "On-site" as const,
    compensation: match.opportunity.stipend_or_salary,
    posted: `Snapshot: ${match.opportunity.snapshot_date}${match.opportunity.closing_on ? ` · closed/closing ${match.opportunity.closing_on}` : ""}`,
    summary: match.opportunity.eligibility_raw,
    requirements: [],
    sourceName: match.opportunity.portal,
    sourceRowId: match.opportunity.source_listing_id,
    sourceIdKind: match.opportunity.source_id_kind,
    sourceUrl: match.opportunity.source_url,
    snapshotDate: match.opportunity.snapshot_date,
    recordKind: match.opportunity.record_kind,
    backendOpportunity: match.opportunity,
    interviewQuestions: [],
  };
  return {
    opportunity,
    outcome: match.outcome,
    eligible: match.eligible,
    relevanceScore: match.score,
    requirements,
    matchedCount: requirements.filter((item) => item.status === "met").length,
    missing: requirements.filter((item) => item.status === "missing"),
    needsInfo: requirements.filter((item) => item.status === "unknown"),
  };
}

async function fetchMatches(url: string, profile: UserProfile) {
  const response = await fetch(url, { method: "POST", headers: { "content-type": "application/json" }, cache: "no-store", body: JSON.stringify({ profile, options: { max_results: 12, city_preference: profile.location_city, state_preference: profile.location_state } }) });
  if (!response.ok) throw new Error("Match request failed");
  const result = await response.json() as { matches: BackendMatch[] };
  return result.matches.map(backendToProduct);
}

export async function getBackendMatches(candidate: CandidateProfile) {
  const profile = candidateToUserProfile(candidate);
  const primary = apiUrl("/api/matches");
  try { return await fetchMatches(primary, profile); }
  catch {
    if (primary.startsWith("/")) throw new Error("Matching is temporarily unavailable");
    return fetchMatches("/api/matches", profile);
  }
}
