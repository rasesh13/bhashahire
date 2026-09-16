import { list, numberOrUndefined, parseCsv, truthy } from "@/lib/backend/csv";
import type { Course, Opportunity } from "@/lib/backend/types";
import { readFile } from "node:fs/promises";
import path from "node:path";

export const opportunityHeaders = ["portal", "source_listing_id", "source_id_kind", "source_url", "record_kind", "title", "employer", "opportunity_type", "city", "state", "education_required", "trades_required", "certifications_required", "skills_required", "min_experience_months", "age_min", "age_max", "travel_required", "shifts_required", "start_by", "other_mandatory_conditions", "stipend_or_salary", "eligibility_raw", "posted_on", "closing_on", "snapshot_date", "is_active_in_snapshot"];
export const courseHeaders = ["course_id", "course_name", "provider", "city", "state", "qualification_targeted", "skills_covered", "duration_weeks", "fees_inr", "contact_info", "source_url", "snapshot_date", "record_kind"];

let importedOpportunities: Opportunity[] | undefined;
let importedCourses: Course[] | undefined;

function assertHeaders(rows: Record<string, string>[], expected: string[]) {
  const actual = Object.keys(rows[0] || {});
  const missing = expected.filter((header) => !actual.includes(header));
  if (missing.length) throw new Error(`Missing CSV headers: ${missing.join(", ")}`);
}

function assertHttpUrl(value: string, label: string) {
  let parsed: URL;
  try { parsed = new URL(value); } catch { throw new Error(`${label} must be a valid URL`); }
  if (!['https:', 'http:'].includes(parsed.protocol)) throw new Error(`${label} must use http or https`);
}

export function parseOpportunities(text: string) {
  const rows = parseCsv(text); assertHeaders(rows, opportunityHeaders);
  return rows.map((row, index) => {
    assertHttpUrl(row.source_url, `Opportunity row ${index + 2} source_url`);
    const experience = numberOrUndefined(row.min_experience_months) ?? 0;
    if (experience < 0) throw new Error(`Opportunity row ${index + 2} has negative experience`);
    return ({
    portal: row.portal as Opportunity["portal"], source_listing_id: row.source_listing_id, source_id_kind: row.source_id_kind as Opportunity["source_id_kind"], source_url: row.source_url, record_kind: row.record_kind as Opportunity["record_kind"], title: row.title, employer: row.employer,
    opportunity_type: row.opportunity_type as Opportunity["opportunity_type"], city: row.city, state: row.state, education_required: list(row.education_required),
    trades_required: list(row.trades_required), certifications_required: list(row.certifications_required), skills_required: list(row.skills_required), min_experience_months: experience,
    age_min: numberOrUndefined(row.age_min), age_max: numberOrUndefined(row.age_max), travel_required: row.travel_required === "" ? undefined : truthy(row.travel_required), shifts_required: list(row.shifts_required), start_by: row.start_by || undefined, other_mandatory_conditions: list(row.other_mandatory_conditions), stipend_or_salary: row.stipend_or_salary, eligibility_raw: row.eligibility_raw,
    posted_on: row.posted_on || undefined, closing_on: row.closing_on || undefined, snapshot_date: row.snapshot_date, is_active_in_snapshot: truthy(row.is_active_in_snapshot),
  }); }).filter((item) => ["NCS", "NAPS", "NATS", "OFFICIAL_NOTICE", "DEMO"].includes(item.portal) && ["listing", "advertisement_trade", "snapshot_row", "demo"].includes(item.source_id_kind) && ["verified", "demo"].includes(item.record_kind) && item.source_listing_id && item.title && item.employer && item.is_active_in_snapshot);
}

export function parseCourses(text: string) {
  const rows = parseCsv(text); assertHeaders(rows, courseHeaders);
  return rows.map((row, index) => { assertHttpUrl(row.source_url, `Course row ${index + 2} source_url`); return ({ course_id: row.course_id, course_name: row.course_name, provider: row.provider, city: row.city, state: row.state,
    qualification_targeted: list(row.qualification_targeted), skills_covered: list(row.skills_covered), duration_weeks: Number(row.duration_weeks || 0),
    fees_inr: numberOrUndefined(row.fees_inr), contact_info: row.contact_info, source_url: row.source_url, snapshot_date: row.snapshot_date, record_kind: row.record_kind as Course["record_kind"],
  }); }).filter((item) => item.course_id && item.course_name && ["verified", "demo"].includes(item.record_kind));
}

async function loadSnapshot(filename: string) {
  const snapshotDirectory = process.env.SNAPSHOT_DIR || "./data/snapshots";
  const snapshotPath = path.resolve(/* turbopackIgnore: true */ process.cwd(), snapshotDirectory, filename);
  return readFile(snapshotPath, "utf8");
}

export async function getSnapshots() {
  if (!importedOpportunities) importedOpportunities = parseOpportunities(await loadSnapshot("opportunities.csv"));
  if (!importedCourses) importedCourses = parseCourses(await loadSnapshot("courses.csv"));
  return { opportunities: importedOpportunities!, courses: importedCourses! };
}

export async function importSnapshot(type: "opportunities" | "courses", csv: string) {
  if (type === "opportunities") {
    const opportunities = parseOpportunities(csv);
    importedOpportunities = opportunities;
    return opportunities.length;
  }
  const courses = parseCourses(csv);
  importedCourses = courses;
  return courses.length;
}
