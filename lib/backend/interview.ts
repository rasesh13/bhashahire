import { z } from "zod";
import { claudeJson } from "@/lib/ai/anthropic";
import { interviewEvaluationSchema } from "@/lib/backend/schemas";
import type { InterviewEvaluation, InterviewQuestion, MatchResult, Opportunity, UserProfile } from "@/lib/backend/types";

const questionSchema = z.object({
  id: z.string().trim().min(1),
  question: z.string().trim().min(5),
  question_hi: z.string().trim().min(5),
  model_answer: z.string().trim().min(5),
  model_answer_hi: z.string().trim().min(5),
  checking: z.string().trim().min(3),
  checking_hi: z.string().trim().min(3),
  tip: z.string().trim().min(3),
  tip_hi: z.string().trim().min(3),
}).strict();
const questionListSchema = z.object({ questions: z.array(questionSchema).length(5) }).strict();

const safeExperience = (profile: UserProfile) => profile.practical_experience[0]?.description || profile.work_experience[0]?.description || "the practical experience recorded in my profile";

export function deterministicInterviewQuestions(profile: UserProfile, opportunity: Opportunity): InterviewQuestion[] {
  const skillOne = opportunity.skills_required[0] || opportunity.trades_required[0] || "the main work skill";
  const skillTwo = opportunity.skills_required[1] || "quality and accuracy";
  const experience = safeExperience(profile);
  const rows = [
    [`Tell us about yourself and why you want this ${opportunity.title} role.`, `अपने बारे में बताइए और आप ${opportunity.title} भूमिका क्यों चाहते हैं?`, `My confirmed profile includes ${profile.education.map((item) => item.level).join(" and ") || "entry-level learning"}. I have practical exposure to ${experience}. I want this role to learn responsibly under supervision.`, `मेरी पक्की प्रोफ़ाइल में ${profile.education.map((item) => item.level).join(" और ") || "शुरुआती सीख"} है। मुझे ${experience} का व्यावहारिक अनुभव है। मैं निगरानी में जिम्मेदारी से सीखना चाहता/चाहती हूँ।`, "A truthful link between the candidate's profile and this role", "प्रोफ़ाइल और भूमिका के बीच सच्चा संबंध", "Keep this under 45 seconds and do not claim experience you cannot prove.", "जवाब 45 सेकंड से छोटा रखें और ऐसा अनुभव न बताएँ जिसका प्रमाण नहीं है।"],
    [`How have you used ${skillOne} in practice?`, `आपने ${skillOne} का व्यावहारिक उपयोग कैसे किया है?`, `I have only the experience recorded in my profile: ${experience}. I would explain the exact task, the safe steps I followed, and what I asked a supervisor to verify.`, `मेरी प्रोफ़ाइल में दर्ज अनुभव ही मेरा अनुभव है: ${experience}। मैं सही काम, सुरक्षित कदम और सुपरवाइज़र से कराई गई जाँच बताऊँगा/बताऊँगी।`, `Specific evidence for ${skillOne}`, `${skillOne} का स्पष्ट प्रमाण`, "Give one real example with your own actions.", "अपने किए हुए काम का एक सच्चा उदाहरण दें।"],
    [`How would you avoid mistakes while working with ${skillTwo}?`, `${skillTwo} में गलती से कैसे बचेंगे?`, "I would confirm the instruction, prepare the correct tools or source records, work step by step, check the result, and report anything outside my authority.", "मैं निर्देश पक्का करूँगा/करूँगी, सही औज़ार या source record तैयार करूँगा/करूँगी, क्रम से काम और जाँच करूँगा/करूँगी और सीमा से बाहर की बात बताऊँगा/बताऊँगी।", "Safety, accuracy, and willingness to escalate", "सुरक्षा, शुद्धता और सही समय पर मदद लेना", "Name the check you would perform before saying the task is complete.", "काम पूरा कहने से पहले की जाँच जरूर बताएँ।"],
    ["What would you do if you did not understand an instruction?", "अगर कोई निर्देश समझ न आए तो आप क्या करेंगे?", "I would pause, repeat what I understood, ask a clear question, and continue only when the task and safety steps are clear.", "मैं रुकूँगा/रुकूँगी, जो समझा उसे दोहराऊँगा/दोहराऊँगी, साफ़ सवाल पूछूँगा/पूछूँगी और काम व सुरक्षा समझने पर ही आगे बढ़ूँगा/बढ़ूँगी।", "Honest communication and safe judgement", "ईमानदार संवाद और सुरक्षित निर्णय", "Employers value a safe question more than pretending to know.", "जानने का दिखावा करने से बेहतर सुरक्षित सवाल पूछना है।"],
    ["When can you start, and can you meet the location or shift requirements?", "आप कब शुरू कर सकते हैं और क्या जगह या शिफ्ट की शर्त पूरी कर सकते हैं?", `My confirmed availability is ${profile.availability.start_date || "not yet fixed"}; my shift preference is ${profile.availability.shift_preference || "not yet confirmed"}; travel is ${profile.availability.can_travel === undefined ? "not yet confirmed" : profile.availability.can_travel ? "possible" : "not possible"}.`, `मेरी पक्की उपलब्धता ${profile.availability.start_date || "अभी तय नहीं"} है; शिफ्ट ${profile.availability.shift_preference || "अभी पक्की नहीं"} है; यात्रा ${profile.availability.can_travel === undefined ? "अभी पक्की नहीं" : profile.availability.can_travel ? "संभव है" : "संभव नहीं है"}।`, "A direct and reliable availability answer", "उपलब्धता का सीधा और भरोसेमंद जवाब", "If something is not confirmed, say so and offer a date to confirm it.", "जो बात पक्की नहीं है उसे साफ़ कहें और पुष्टि का समय बताएँ।"],
  ];
  return rows.map(([question, question_hi, model_answer, model_answer_hi, checking, checking_hi, tip, tip_hi], index) => ({ id: `det-${index + 1}`, question, question_hi, model_answer, model_answer_hi, checking, checking_hi, tip, tip_hi }));
}

export async function generateInterviewQuestions(profile: UserProfile, opportunity: Opportunity, eligibility?: Pick<MatchResult, "outcome" | "requirements">) {
  const fallback = deterministicInterviewQuestions(profile, opportunity);
  const claude = await claudeJson({
    system: "Create exactly five realistic entry-level interview questions for the selected role. Use only facts in the supplied profile and opportunity. Never invent experience, certificates, qualifications, or employer facts. Provide simple faithful English and Hindi model answers, what the interviewer checks, and one short tip. Unknown facts must stay unknown. Return JSON only.",
    prompt: `Profile: ${JSON.stringify(profile)}\nOpportunity: ${JSON.stringify(opportunity)}\nDeterministic eligibility context: ${JSON.stringify(eligibility || {})}\nReturn {"questions":[five objects with id, question, question_hi, model_answer, model_answer_hi, checking, checking_hi, tip, tip_hi]}.`,
    schema: questionListSchema,
    maxTokens: 2600,
  }).catch(() => null);
  return { questions: claude?.questions || fallback, provider: claude ? "claude" as const : "deterministic" as const };
}

export function deterministicInterviewEvaluation(opportunity: Opportunity, question: string, candidateAnswer: string): InterviewEvaluation {
  const answer = candidateAnswer.trim();
  const roleTerms = [...opportunity.skills_required, ...opportunity.trades_required].filter((term) => answer.toLowerCase().includes(term.toLowerCase()));
  const mentionsSafety = /safe|safety|ppe|switch off|isolate|check|verify|सुरक्षा|बंद|जाँच/iu.test(answer);
  const hasExample = /i (?:did|used|helped|worked)|maine|मैंने|example|उदाहरण/iu.test(answer);
  const strengths = [answer.length >= 40 && "You gave a complete answer.", hasExample && "You included a personal example.", roleTerms.length && `You connected the answer to ${roleTerms.slice(0, 2).join(" and ")}.`, mentionsSafety && "You mentioned a safety or checking step."].filter(Boolean) as string[];
  const strengthsHi = [answer.length >= 40 && "आपने पूरा जवाब दिया।", hasExample && "आपने अपना उदाहरण शामिल किया।", roleTerms.length && `आपने जवाब को ${roleTerms.slice(0, 2).join(" और ")} से जोड़ा।`, mentionsSafety && "आपने सुरक्षा या जाँच का कदम बताया।"].filter(Boolean) as string[];
  const missingPoints = [!hasExample && "Add one specific example from your real experience.", !roleTerms.length && `Connect the answer to one role skill such as ${opportunity.skills_required[0] || opportunity.trades_required[0] || "the main task"}.`, !mentionsSafety && /electric|fitter|machine|workshop/iu.test(`${opportunity.title} ${question}`) && "Name the safety check you would perform first."].filter(Boolean) as string[];
  const missingPointsHi = [!hasExample && "अपने सच्चे अनुभव का एक स्पष्ट उदाहरण जोड़ें।", !roleTerms.length && `जवाब को भूमिका के एक हुनर—जैसे ${opportunity.skills_required[0] || opportunity.trades_required[0] || "मुख्य काम"}—से जोड़ें।`, !mentionsSafety && /electric|fitter|machine|workshop/iu.test(`${opportunity.title} ${question}`) && "सबसे पहले की जाने वाली सुरक्षा जाँच बताएँ।"].filter(Boolean) as string[];
  const score = Math.max(25, Math.min(90, 45 + strengths.length * 12 - missingPoints.length * 5));
  return {
    strengths: strengths.length ? strengths : ["You answered in your own words."],
    strengths_hi: strengthsHi.length ? strengthsHi : ["आपने अपने शब्दों में जवाब दिया।"],
    missing_points: missingPoints,
    missing_points_hi: missingPointsHi,
    ...(missingPoints.some((item) => /safety/iu.test(item)) ? { safety_issue: "A safety-critical answer should state the first safety check." } : {}),
    ...(missingPoints.some((item) => /safety/iu.test(item)) ? { safety_issue_hi: "सुरक्षा से जुड़े जवाब में पहली सुरक्षा जाँच बतानी चाहिए।" } : {}),
    concise_feedback: `${strengths.length ? strengths[0] : "Good start."} ${missingPoints[0] || "Keep the same clear and honest structure."}`,
    concise_feedback_hi: `${strengthsHi.length ? strengthsHi[0] : "अच्छी शुरुआत।"} ${missingPointsHi[0] || "इसी साफ़ और ईमानदार क्रम को बनाए रखें।"}`,
    improved_answer: `${answer}${answer && !/[.!?।]$/.test(answer) ? "." : ""}${missingPoints.length ? ` I would also ${missingPoints[0].toLowerCase().replace(/^add |^connect /, "add ")}` : ""}`.trim(),
    improved_answer_hi: `${answer}${answer && !/[.!?।]$/.test(answer) ? "।" : ""}${missingPointsHi.length ? ` साथ ही, ${missingPointsHi[0]}` : ""}`.trim(),
    score,
  };
}

export async function evaluateInterviewAnswer(profile: UserProfile, opportunity: Opportunity, question: string, candidateAnswer: string) {
  const fallback = deterministicInterviewEvaluation(opportunity, question, candidateAnswer);
  const claude = await claudeJson({
    system: "Evaluate only the content of a job seeker's interview answer. Do not assess accent, voice, personality, emotion, confidence, or tone. Be friendly, concrete, and conservative. Use only the supplied text and role facts. Return JSON only.",
    prompt: `Profile: ${JSON.stringify(profile)}\nOpportunity: ${JSON.stringify(opportunity)}\nQuestion: ${question}\nCandidate answer: ${candidateAnswer}\nReturn faithful English and Hindi fields: strengths, strengths_hi, missing_points, missing_points_hi, optional safety_issue and safety_issue_hi, concise_feedback, concise_feedback_hi, improved_answer, improved_answer_hi, and optional integer score 0-100. Do not invent candidate facts in either improved answer.`,
    schema: interviewEvaluationSchema,
    maxTokens: 1000,
  }).catch(() => null);
  return { evaluation: claude || fallback, provider: claude ? "claude" as const : "deterministic" as const, scope: "answer_content_only" as const };
}
