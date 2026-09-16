import { z } from "zod";
import { claudeJson } from "@/lib/ai/anthropic";
import { assessOpportunity } from "@/lib/backend/matching-engine";
import type { ClarificationQuestion, Opportunity, UserProfile } from "@/lib/backend/types";

const wordingSchema = z.object({ question: z.string().trim().min(5), question_hi: z.string().trim().min(5) }).strict();

function baseQuestion(field: ClarificationQuestion["field"], expected: string): Omit<ClarificationQuestion, "source"> {
  if (field === "travel") return { field, question: `Can you travel or relocate for a role in ${expected}?`, question_hi: `क्या आप ${expected} में काम के लिए आ-जा सकते हैं या रह सकते हैं?`, options: [
    { label: "Yes, I can travel", label_hi: "हाँ, मैं आ-जा सकता/सकती हूँ", value: "yes" },
    { label: "No, I cannot travel", label_hi: "नहीं, मैं यात्रा नहीं कर सकता/सकती", value: "no" },
    { label: "I am not sure", label_hi: "अभी पक्का नहीं", value: "unknown" },
  ] };
  if (field === "shift") return { field, question: `Can you work the listed ${expected} shift?`, question_hi: `क्या आप बताई गई ${expected} शिफ्ट में काम कर सकते हैं?`, options: [
    { label: "Any or rotational shift", label_hi: "कोई भी या रोटेशनल शिफ्ट", value: "Any" },
    { label: "Day shift only", label_hi: "सिर्फ दिन की शिफ्ट", value: "Morning" },
    { label: "I need to confirm", label_hi: "मुझे पुष्टि करनी है", value: "unknown" },
  ] };
  if (field === "certification") return { field, question: `Do you have the original or verifiable ${expected} certificate?`, question_hi: `क्या आपके पास मूल या सत्यापित होने योग्य ${expected} प्रमाणपत्र है?`, options: [
    { label: "Yes, I have it", label_hi: "हाँ, मेरे पास है", value: expected },
    { label: "No, I do not have it", label_hi: "नहीं, मेरे पास नहीं है", value: "no" },
    { label: "I need to check", label_hi: "मुझे जाँच करनी है", value: "unknown" },
  ] };
  if (field === "skill") return { field, question: `Have you personally practised ${expected}?`, question_hi: `क्या आपने स्वयं ${expected} का अभ्यास किया है?`, options: [
    { label: "Yes, with practical experience", label_hi: "हाँ, व्यावहारिक अनुभव है", value: expected },
    { label: "No, not yet", label_hi: "नहीं, अभी नहीं", value: "no" },
    { label: "Only in theory", label_hi: "सिर्फ सिद्धांत में", value: "unknown" },
  ] };
  if (field === "experience") return { field, question: `Do you have documented formal experience for ${expected}?`, question_hi: `क्या आपके पास ${expected} का दस्तावेज़ी औपचारिक अनुभव है?`, options: [
    { label: "Yes, I have documents", label_hi: "हाँ, मेरे पास दस्तावेज़ हैं", value: "yes" },
    { label: "No, only practical experience", label_hi: "नहीं, सिर्फ व्यावहारिक अनुभव है", value: "no" },
    { label: "I need to check", label_hi: "मुझे जाँच करनी है", value: "unknown" },
  ] };
  if (field === "start") return { field, question: `Could you start by ${expected}?`, question_hi: `क्या आप ${expected} तक काम शुरू कर सकते हैं?`, options: [
    { label: "Yes, immediately", label_hi: "हाँ, तुरंत", value: "immediate" },
    { label: "Within two weeks", label_hi: "दो सप्ताह में", value: "two_weeks" },
    { label: "Not sure", label_hi: "अभी पक्का नहीं", value: "unknown" },
  ] };
  return { field: "age", question: `This listing has an age rule (${expected}). Is your age within that range?`, question_hi: `इस listing में उम्र की शर्त है (${expected})। क्या आपकी उम्र इस सीमा में है?`, options: [
    { label: "Yes, within the range", label_hi: "हाँ, सीमा के अंदर", value: "in_range" },
    { label: "No, outside the range", label_hi: "नहीं, सीमा के बाहर", value: "no" },
    { label: "Prefer to confirm later", label_hi: "बाद में पुष्टि करूँगा/करूँगी", value: "unknown" },
  ] };
}

export async function generateClarification(profile: UserProfile, opportunities: Opportunity[]): Promise<ClarificationQuestion | null> {
  const unknown = opportunities
    .map((opportunity) => assessOpportunity(profile, opportunity))
    .sort((a, b) => b.score - a.score)
    .flatMap((match) => match.requirements.map((requirement) => ({ requirement, opportunity: match.opportunity })))
    .find(({ requirement }) => requirement.status === "unknown" && ["certification", "skill", "travel", "location", "shift", "start", "experience", "age"].includes(requirement.type));
  if (!unknown) return null;
  const field = unknown.requirement.type === "location" ? "travel" : unknown.requirement.type as ClarificationQuestion["field"];
  const base = baseQuestion(field, unknown.requirement.expected);
  const wording = await claudeJson({
    system: "Rewrite one job-seeker clarification question in simple English and faithful conversational Hindi. Do not change what fact is being asked and do not add assumptions. Return JSON only.",
    prompt: `Role: ${unknown.opportunity.title}\nRequired fact: ${unknown.requirement.expected}\nEnglish: ${base.question}\nHindi: ${base.question_hi}`,
    schema: wordingSchema,
    maxTokens: 300,
  }).catch(() => null);
  return { ...base, ...(wording || {}), source: wording ? "claude" : "deterministic" };
}
