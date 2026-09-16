import { claudeJson } from "@/lib/ai/anthropic";
import { userProfileSchema } from "@/lib/backend/schemas";
import type { SkillEvidence, UserProfile } from "@/lib/backend/types";

export const PROFILE_SYSTEM_PROMPT = `You extract an evidence-backed job-seeker profile from a short Hindi, English, or Hinglish self-description.
Return one JSON object only. Be conservative: unknown facts stay absent and must be named in uncertain_fields. Never invent qualifications, certificates, employers, experience, age, availability, or contact details. Never infer caste, religion, gender, disability, or other protected attributes. Keep informal/practical work in practical_experience; only explicit paid or documented employment belongs in work_experience. For every skill include a short faithful transcript quote or close excerpt as evidence and high, medium, or low confidence. Contact details may be included only when deliberately spoken by the candidate.`;

const skillPatterns: { name: string; pattern: RegExp }[] = [
  { name: "customer handling", pattern: /customer|ग्राहक|parents?|लोगों से बात/iu },
  { name: "billing", pattern: /billing|बिलिंग|fee|फीस/iu },
  { name: "stock management", pattern: /stock|inventory|स्टॉक/iu },
  { name: "residential wiring", pattern: /wiring|वायरिंग/iu },
  { name: "electrical troubleshooting", pattern: /fault|repair|electrical|electrician|बिजली|रिपेयर/iu },
  { name: "MS Excel", pattern: /excel|spreadsheet/iu },
  { name: "MS Word", pattern: /\bword\b|document|letter/iu },
  { name: "data entry", pattern: /data entry|record keeping|records?|attendance|एंट्री/iu },
  { name: "Hindi typing", pattern: /hindi typing|हिंदी टाइप/iu },
  { name: "bench fitting", pattern: /fitting|filing|bench|फिटिंग/iu },
  { name: "measurement tools", pattern: /vernier|measurement|measuring|माप/iu },
  { name: "drilling", pattern: /drilling|ड्रिल/iu },
  { name: "basic safety practices", pattern: /safety|ppe|mains.*off|सुरक्षा/iu },
];

function evidenceExcerpt(transcript: string, pattern: RegExp) {
  const sentence = transcript.split(/(?<=[.!?।])\s+/).find((part) => pattern.test(part));
  return (sentence || transcript).trim().slice(0, 220);
}

function mentionedMonths(lower: string) {
  const number = lower.match(/(\d+)\s*(?:months?|mahine|महीने)/u)?.[1];
  if (number) return Number(number);
  const years = lower.match(/(\d+)\s*(?:saal|years?|साल)/u)?.[1];
  return years ? Number(years) * 12 : undefined;
}

export function deterministicExtract(transcript: string): UserProfile {
  const clean = transcript.trim().slice(0, 12_000);
  const lower = clean.toLowerCase();
  const education: UserProfile["education"] = [];
  const itiTrade = /electric|इलेक्ट्री/iu.test(clean) ? "Electrician" : /fitter|फिटर/iu.test(clean) ? "Fitter" : /copa/iu.test(clean) ? "COPA" : undefined;
  if (/iti|आईटीआई/iu.test(clean)) education.push({ level: "ITI", trade_or_stream: itiTrade });
  if (/graduate|graduation|b\.?(?:a|com|sc)\b|स्नातक/iu.test(clean)) education.push({ level: "Graduate" });
  else if (/diploma|डिप्लोमा/iu.test(clean)) education.push({ level: "Diploma" });
  if (/12th|12वीं|barahvi|बारहवीं/iu.test(clean)) education.push({ level: "12th" });
  else if (/10th|10वीं|dasvi|दसवीं/iu.test(clean)) education.push({ level: "10th" });

  const skills = skillPatterns.filter(({ pattern }) => pattern.test(clean)).map(({ name }) => name);
  const skillEvidence: SkillEvidence[] = skillPatterns
    .filter(({ pattern }) => pattern.test(clean))
    .map(({ name, pattern }) => ({ name, evidence: evidenceExcerpt(clean, pattern), confidence: "high", source: "transcript" }));
  const city = ["Bhopal", "Sehore", "Indore", "Raisen", "Mandideep", "Vidisha", "Jabalpur"].find((item) => lower.includes(item.toLowerCase()));
  const nameMatch = clean.match(/(?:mera naam|my name is|मैं\s+)([a-zA-Z\u0900-\u097F ]{2,40}?)(?=\s+(?:hai|हूँ|है)\b|[.,।]|$)/iu);
  const ageMatch = clean.match(/(?:age|umar|उम्र)\s*(?:is|hai|है|:)?\s*(\d{2})/iu);
  const duration = mentionedMonths(lower);
  const practical = /ghar|home|neighbou?r|aas[ -]?paas|tuition|practice|workshop|घर|आस.?पास|अभ्यास/iu.test(clean);
  const formal = /(?:worked|job|company|employer|naukri|नौकरी).{0,80}(?:months?|years?|saal|महीने|साल)/iu.test(clean) && !practical;
  const email = clean.match(/[\w.+-]+@[\w.-]+\.[A-Za-z]{2,}/)?.[0];
  const phone = clean.match(/(?:\+?91[ -]?)?[6-9]\d{9}/)?.[0];
  const certifications = /iti|आईटीआई/iu.test(clean)
    ? [{ name: `ITI${itiTrade ? ` ${itiTrade}` : ""}`, issuing_body: /ncvt/iu.test(clean) ? "NCVT" : /scvt/iu.test(clean) ? "SCVT" : undefined }]
    : /certificate|certification|प्रमाणपत्र/iu.test(clean) ? [{ name: "Certificate mentioned by candidate" }] : [];

  const uncertainFields = [
    !ageMatch && "age",
    !city && "location",
    !education.length && "education",
    !certifications.length && "certification",
    !skills.length && "skills",
    !/travel|commute|aa sak|जा सक|यात्रा/iu.test(clean) && "travel",
    !/shift|morning|evening|night|rotational|सुबह|शाम|रात/iu.test(clean) && "shift",
    !/immediate|start|join|तुरंत|शुरू/iu.test(clean) && "start_availability",
  ].filter(Boolean) as string[];

  return userProfileSchema.parse({
    ...(nameMatch ? { name: nameMatch[1].trim() } : {}),
    ...(ageMatch ? { age: Number(ageMatch[1]) } : {}),
    ...(city ? { location_city: city, location_state: "Madhya Pradesh" } : {}),
    education,
    certifications,
    skills,
    skill_evidence: skillEvidence,
    practical_experience: practical ? [{ description: clean, ...(duration !== undefined ? { duration_months: duration } : {}), source: "transcript" }] : [],
    work_experience: formal ? [{ duration_months: duration || 0, description: clean }] : [],
    languages: [/hindi|हिंदी|\bmain\b|\bmaine\b|\bmujhe\b/iu.test(clean) ? "Hindi" : "", /english/iu.test(clean) ? "English" : ""].filter(Boolean),
    availability: {
      shift_preference: /rotational/iu.test(clean) ? "Rotational" : /subah|morning/iu.test(clean) && /sham|evening/iu.test(clean) ? "Any" : /subah|morning/iu.test(clean) ? "Morning" : /sham|evening/iu.test(clean) ? "Evening" : /night|रात/iu.test(clean) ? "Night" : undefined,
      can_travel: /can travel|aa sak|commute|जा सक|यात्रा कर/iu.test(clean) ? true : /cannot travel|can't travel|नहीं जा/iu.test(clean) ? false : undefined,
      start_date: /immediate|तुरंत/iu.test(clean) ? "immediate" : undefined,
    },
    constraints: {},
    ...(phone || email ? { contact: { ...(phone ? { phone } : {}), ...(email ? { email } : {}) } } : {}),
    uncertain_fields: uncertainFields,
    confirmed_absent: /fresher|no formal experience|कोई नौकरी नहीं/iu.test(clean) ? ["formal_experience"] : [],
  }) as UserProfile;
}

async function claudeExtract(transcript: string): Promise<UserProfile | null> {
  return await claudeJson({
    system: PROFILE_SYSTEM_PROMPT,
    schema: userProfileSchema,
    prompt: `Return this shape exactly:\n{\n  "name"?: string, "age"?: number, "location_city"?: string, "location_state"?: string,\n  "education": [{"level":"10th|12th|ITI|Diploma|Graduate|Other","trade_or_stream"?:string,"year"?:number}],\n  "certifications": [{"name":string,"issuing_body"?:string,"year"?:number}],\n  "skills": [string],\n  "skill_evidence": [{"name":string,"evidence":string,"confidence":"high|medium|low","source":"transcript"}],\n  "practical_experience": [{"description":string,"duration_months"?:number,"source":"transcript"}],\n  "work_experience": [{"role"?:string,"sector"?:string,"duration_months":number,"description"?:string}],\n  "languages": [string],\n  "availability": {"shift_preference"?:"Morning|Evening|Night|Rotational|Any","can_travel"?:boolean,"max_commute_km"?:number,"start_date"?:string},\n  "constraints": {"notes"?:string,"shift_constraints"?:string,"travel_constraints"?:string},\n  "contact"?: {"phone"?:string,"whatsapp"?:string,"email"?:string},\n  "uncertain_fields": [string], "confirmed_absent": [string]\n}\nTranscript:\n${transcript.slice(0, 12_000)}`,
  }) as UserProfile | null;
}

export async function extractProfile(transcript: string) {
  const claude = await claudeExtract(transcript).catch(() => null);
  return {
    profile: claude || deterministicExtract(transcript),
    provider: claude ? "claude" as const : "deterministic" as const,
    ...(claude ? {} : { notice: "Deterministic extraction was used; no transcript was sent to Claude." }),
  };
}
