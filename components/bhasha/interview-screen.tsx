"use client";

import Image from "next/image";
import { useEffect, useRef, useState } from "react";
import {
  ArrowLeft,
  BookOpenText,
  Check,
  ChevronDown,
  ExternalLink,
  Lightbulb,
  LoaderCircle,
  Mic,
  PlayCircle,
  RotateCcw,
  Sparkles,
  Square,
  Target,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { candidateToUserProfile } from "@/lib/backend-client";
import { apiUrl } from "@/lib/api-url";
import type { InterviewEvaluation } from "@/lib/backend/types";
import type {
  AppLanguage,
  CandidateProfile,
  InterviewQuestion,
  OpportunityMatch,
} from "@/lib/product-types";

interface SpeechResultEvent extends Event {
  resultIndex: number;
  results: {
    length: number;
    [index: number]: {
      isFinal: boolean;
      [index: number]: { transcript: string };
    };
  };
}
interface SpeechRecognitionLike {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  onresult: ((event: SpeechResultEvent) => void) | null;
  onerror: (() => void) | null;
  onend: (() => void) | null;
  start(): void;
  stop(): void;
}
type SpeechWindow = Window &
  typeof globalThis & {
    SpeechRecognition?: new () => SpeechRecognitionLike;
    webkitSpeechRecognition?: new () => SpeechRecognitionLike;
  };

const learningResources = {
  electrician: {
    sites: [
      { title: "Skill India", url: "https://www.skillindia.gov.in/", en: "Training and job readiness", hi: "प्रशिक्षण और नौकरी की तैयारी" },
      { title: "National Career Service", url: "https://www.ncs.gov.in/", en: "Career guidance and jobs", hi: "करियर मार्गदर्शन और नौकरियाँ" },
    ],
    videos: [
      { title: "Electrical wiring basics", titleHi: "बिजली वायरिंग की बुनियाद", url: "https://www.youtube.com/results?search_query=electrical+wiring+basics+for+beginners" },
      { title: "Residential wiring practice", titleHi: "घरेलू वायरिंग अभ्यास", url: "https://www.youtube.com/results?search_query=residential+wiring+practice+for+electrician" },
    ],
  },
  fitter: {
    sites: [
      { title: "Skill India", url: "https://www.skillindia.gov.in/", en: "Trade training", hi: "ट्रेड प्रशिक्षण" },
      { title: "PMKVY", url: "https://pmkvyofficial.org/", en: "Short skill courses", hi: "कौशल के छोटे कोर्स" },
    ],
    videos: [
      { title: "Workshop fitting basics", titleHi: "फिटिंग वर्कशॉप की बुनियाद", url: "https://www.youtube.com/results?search_query=fitter+trade+workshop+basics" },
      { title: "Safety in fitting work", titleHi: "फिटिंग काम में सुरक्षा", url: "https://www.youtube.com/results?search_query=fitter+safety+workshop+training" },
    ],
  },
  office: {
    sites: [
      { title: "NCS Career Guide", url: "https://www.ncs.gov.in/", en: "Office career guidance", hi: "ऑफिस करियर मार्गदर्शन" },
      { title: "Skill India", url: "https://www.skillindia.gov.in/", en: "Digital skills programmes", hi: "डिजिटल कौशल कार्यक्रम" },
    ],
    videos: [
      { title: "Customer service skills", titleHi: "ग्राहक सेवा कौशल", url: "https://www.youtube.com/results?search_query=customer+service+communication+skills+training" },
      { title: "Data entry and accuracy", titleHi: "डेटा एंट्री और शुद्धता", url: "https://www.youtube.com/results?search_query=data+entry+accuracy+tips+for+beginners" },
    ],
  },
} as const;

const toProductQuestion = (question: {
  id: string;
  question: string;
  question_hi: string;
  model_answer: string;
  model_answer_hi: string;
  checking: string;
  checking_hi: string;
  tip: string;
  tip_hi: string;
}): InterviewQuestion => ({
  id: question.id,
  question: question.question,
  questionHi: question.question_hi,
  answer: question.model_answer,
  answerHi: question.model_answer_hi,
  checking: question.checking,
  checkingHi: question.checking_hi,
  tip: question.tip,
  tipHi: question.tip_hi,
});

export function InterviewScreen({
  language,
  profile,
  match,
  onBack,
  onComplete,
}: {
  language: AppLanguage;
  profile: CandidateProfile;
  match: OpportunityMatch;
  onBack: () => void;
  onComplete: () => void;
}) {
  const [interviewLanguage, setInterviewLanguage] =
    useState<AppLanguage>(language);
  const hi = interviewLanguage === "hi";
  const [questions, setQuestions] = useState(
    match.opportunity.interviewQuestions,
  );
  const [open, setOpen] = useState<string | null>(questions[0]?.id ?? null);
  const [provider, setProvider] = useState<"claude" | "deterministic">(
    "deterministic",
  );
  const [loading, setLoading] = useState(
    Boolean(match.opportunity.backendOpportunity),
  );
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [evaluations, setEvaluations] = useState<
    Record<string, InterviewEvaluation>
  >({});
  const [practising, setPractising] = useState<string | null>(null);
  const [evaluating, setEvaluating] = useState<string | null>(null);
  const [error, setError] = useState("");
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);

  useEffect(() => {
    const opportunity = match.opportunity.backendOpportunity;
    if (!opportunity) return;
    const controller = new AbortController();
    fetch(apiUrl("/api/interview/generate"), {
      method: "POST",
      headers: { "content-type": "application/json" },
      cache: "no-store",
      signal: controller.signal,
      body: JSON.stringify({
        profile: candidateToUserProfile(profile),
        opportunity,
        language: "bilingual",
      }),
    })
      .then(async (response) => {
        const result = (await response.json()) as {
          questions?: Parameters<typeof toProductQuestion>[0][];
          provider?: "claude" | "deterministic";
          error?: string;
        };
        if (!response.ok || !result.questions?.length)
          throw new Error(
            result.error || "Interview questions could not be generated",
          );
        const next = result.questions.map(toProductQuestion);
        setQuestions(next);
        setOpen(next[0]?.id ?? null);
        setProvider(result.provider || "deterministic");
      })
      .catch((requestError) => {
        if (
          requestError instanceof DOMException &&
          requestError.name === "AbortError"
        )
          return;
        setError(
          "Fresh questions were unavailable; the safe role-specific fallback is shown. / नए सवाल उपलब्ध नहीं थे; सुरक्षित fallback दिखाया गया है।",
        );
      })
      .finally(() => setLoading(false));
    return () => controller.abort();
  }, [language, match.opportunity.backendOpportunity, profile]);

  const startVoiceAnswer = (question: InterviewQuestion) => {
    setError("");
    if (practising === question.id) {
      recognitionRef.current?.stop();
      return;
    }
    const speechWindow = window as SpeechWindow;
    const Recognition = (speechWindow.SpeechRecognition ??
      speechWindow.webkitSpeechRecognition) as
      | (new () => SpeechRecognitionLike)
      | undefined;
    if (!Recognition) {
      setError(
        hi
          ? "इस browser में voice-to-text उपलब्ध नहीं है। नीचे अपना जवाब लिखें।"
          : "Voice-to-text is unavailable in this browser. Type your answer below.",
      );
      return;
    }
    const recognition = new Recognition();
    let confirmed = answers[question.id] || "";
    recognition.continuous = true;
    recognition.interimResults = true;
    recognition.lang = hi ? "hi-IN" : "en-IN";
    recognition.onresult = (event) => {
      let interim = "";
      for (
        let index = event.resultIndex;
        index < event.results.length;
        index += 1
      ) {
        const result = event.results[index];
        const phrase = result[0]?.transcript || "";
        if (result.isFinal) confirmed = `${confirmed} ${phrase}`.trim();
        else interim += phrase;
      }
      setAnswers((current) => ({
        ...current,
        [question.id]: `${confirmed} ${interim}`.trim(),
      }));
    };
    recognition.onerror = () => {
      setError(
        hi
          ? "Voice capture रुक गया। मिला हुआ text जाँचें या जवाब लिखें।"
          : "Voice capture stopped. Review the captured text or type your answer.",
      );
      setPractising(null);
    };
    recognition.onend = () => setPractising(null);
    recognitionRef.current = recognition;
    setPractising(question.id);
    recognition.start();
  };

  const evaluate = async (question: InterviewQuestion) => {
    const candidateAnswer = answers[question.id]?.trim();
    const opportunity = match.opportunity.backendOpportunity;
    if (!candidateAnswer || !opportunity) {
      setError(
        hi
          ? "पहले अपना जवाब बोलें या लिखें।"
          : "Speak or type your answer first.",
      );
      return;
    }
    setError("");
    setEvaluating(question.id);
    try {
      const response = await fetch(apiUrl("/api/interview/evaluate"), {
        method: "POST",
        headers: { "content-type": "application/json" },
        cache: "no-store",
        body: JSON.stringify({
          profile: candidateToUserProfile(profile),
          opportunity,
          question: question.question,
          candidateAnswer,
        }),
      });
      const result = (await response.json()) as {
        evaluation?: InterviewEvaluation;
        error?: string;
      };
      if (!response.ok || !result.evaluation)
        throw new Error(result.error || "Evaluation failed");
      setEvaluations((current) => ({
        ...current,
        [question.id]: result.evaluation!,
      }));
    } catch (evaluationError) {
      setError(
        evaluationError instanceof Error
          ? evaluationError.message
          : "Evaluation failed",
      );
    } finally {
      setEvaluating(null);
    }
  };

  const reviewed = Object.keys(evaluations).length;
  const roleText = `${match.opportunity.title} ${profile.trade ?? ""}`.toLowerCase();
  const tradeKey = /office|data|customer|support|billing/.test(roleText)
    ? "office"
    : /fitter|mechanic|assembly|workshop|tool/.test(roleText)
      ? "fitter"
      : "electrician";
  const resources = learningResources[tradeKey];
  return (
    <div className="mx-auto w-full max-w-[1320px] px-4 pb-28 pt-7 sm:px-7 lg:px-12 lg:pt-9">
      <button
        onClick={onBack}
        className="mb-5 inline-flex min-h-10 items-center gap-2 rounded-xl pr-3 text-sm font-extrabold text-[#557067] hover:bg-[#e9f1ea]"
      >
        <ArrowLeft className="size-4" />
        {hi ? "अवसर पर वापस" : "Back to opportunity"}
      </button>
      <div
        className="mb-4 flex w-fit rounded-xl border border-[#cad8cd] bg-white p-1 shadow-sm"
        role="group"
        aria-label="Interview language"
      >
        <button
          onClick={() => setInterviewLanguage("en")}
          className={`min-h-10 rounded-lg px-4 text-sm font-black ${!hi ? "bg-[#196b4f] text-white" : "text-[#47645a]"}`}
        >
          English
        </button>
        <button
          onClick={() => setInterviewLanguage("hi")}
          className={`min-h-10 rounded-lg px-4 text-sm font-black ${hi ? "bg-[#196b4f] text-white" : "text-[#47645a]"}`}
        >
          हिंदी
        </button>
      </div>
      <section className="relative overflow-hidden rounded-[30px] bg-[#173f34] p-5 text-white shadow-[0_24px_70px_#1c3c3118] sm:p-7">
        <div className="absolute -left-16 -top-24 size-72 rounded-full border-[45px] border-white/5" />
        <div className="relative grid gap-7 lg:grid-cols-[minmax(0,1fr)_360px] lg:items-center">
          <div className="sm:p-2">
            <span className="inline-flex items-center gap-2 rounded-full bg-white/10 px-3 py-2 text-xs font-black">
              <Target className="size-4 text-[#dff0a7]" />
              {hi
                ? "चुनी हुई भूमिका के असली सवाल"
                : "Real questions for the selected role"}
            </span>
            <h1 className="mt-5 font-[family-name:var(--font-display)] text-4xl font-bold tracking-[-.04em] sm:text-5xl">
              {hi
                ? `${match.opportunity.titleHi} की तैयारी`
                : `Prepare for ${match.opportunity.title}`}
            </h1>
            <p className="mt-3 max-w-xl text-[15px] leading-7 text-white/70">
              {hi
                ? `${profile.name} की पुष्टि की गई प्रोफ़ाइल पर 5 सवाल · जवाब बोलें या लिखें · content feedback पाएँ`
                : `5 questions grounded in ${profile.name}'s confirmed profile · speak or type · get content feedback`}
            </p>
            <span className="mt-4 inline-flex rounded-full bg-white/10 px-3 py-1.5 text-[11px] font-black uppercase tracking-wide">
              {loading
                ? hi
                  ? "सवाल बना रहे हैं…"
                  : "Generating questions…"
                : `${provider} questions`}
            </span>
          </div>
          <div className="relative aspect-[16/10] overflow-hidden rounded-[22px] ring-1 ring-white/15">
            <Image
              src="/images/interview-practice.jpg"
              alt={hi ? "इंटरव्यू अभ्यास" : "Interview practice"}
              fill
              sizes="(max-width: 1024px) 100vw, 360px"
              className="object-cover"
              style={{ objectPosition: "center 42%" }}
            />
          </div>
        </div>
      </section>
      {error && (
        <div
          className="mt-4 rounded-xl border border-[#e9c9c2] bg-[#fff4f1] p-3 text-sm font-bold text-[#923f35]"
          role="alert"
        >
          {error}
        </div>
      )}
      <div className="mt-5 grid gap-5 lg:grid-cols-[minmax(0,1.35fr)_minmax(310px,.65fr)]">
        <main className="space-y-3">
          {questions.map((question, index) => {
            const isOpen = open === question.id;
            const evaluation = evaluations[question.id];
            const answer = answers[question.id] || "";
            return (
              <article
                key={question.id}
                className="overflow-hidden rounded-[22px] border border-[#d9e2da] bg-white shadow-[0_10px_35px_#203e3408]"
              >
                <button
                  onClick={() => setOpen(isOpen ? null : question.id)}
                  className="flex w-full items-start gap-4 p-5 text-left"
                >
                  <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-[#e8f1ea] text-sm font-black text-[#196b4f]">
                    {index + 1}
                  </span>
                  <span className="flex-1">
                    <span className="block font-black leading-6 text-[#28483d]">
                      {hi ? question.questionHi : question.question}
                    </span>
                    <small className="mt-1 block text-xs text-[#7a8983]">
                      {hi
                        ? question.checkingHi || "भूमिका से जुड़ी स्पष्ट बात"
                        : question.checking || "A clear role-relevant answer"}
                    </small>
                  </span>
                  <ChevronDown
                    className={`mt-1 size-5 text-[#73827c] transition ${isOpen ? "rotate-180" : ""}`}
                  />
                </button>
                {isOpen && (
                  <div className="border-t border-[#e1e7e1] p-5">
                    <div className="rounded-2xl border border-[#cfe1d2] bg-[#eef6ef] p-4">
                      <p className="flex items-center gap-2 text-xs font-black uppercase tracking-[.09em] text-[#477256]">
                        <Sparkles className="size-4" />
                        {hi
                          ? "पुष्टि की गई प्रोफ़ाइल पर उदाहरण"
                          : "Example grounded in confirmed profile"}
                      </p>
                      <p className="mt-3 text-[15px] leading-7 text-[#365349]">
                        {hi ? question.answerHi : question.answer}
                      </p>
                    </div>
                    <div className="mt-3 flex items-start gap-2 rounded-xl bg-[#fff8e6] p-3 text-xs leading-5 text-[#705e33]">
                      <Lightbulb className="mt-0.5 size-4 shrink-0" />
                      <span>
                        <strong>{hi ? "संकेत:" : "Tip:"}</strong>{" "}
                        {hi ? question.tipHi || question.tip : question.tip}
                      </span>
                    </div>
                    <Textarea
                      value={answer}
                      onChange={(event) =>
                        setAnswers((current) => ({
                          ...current,
                          [question.id]: event.target.value,
                        }))
                      }
                      placeholder={
                        hi
                          ? "अपना जवाब बोलें या यहाँ लिखें…"
                          : "Speak your answer or type it here…"
                      }
                      className="mt-3 min-h-32 rounded-2xl border-[#d6e0d7] bg-white p-4"
                      aria-label={hi ? "आपका जवाब" : "Your answer"}
                    />
                    <div className="mt-3 flex flex-wrap gap-2">
                      <Button
                        onClick={() => startVoiceAnswer(question)}
                        className={`min-h-10 rounded-xl font-black ${practising === question.id ? "bg-[#c24f40] hover:bg-[#ac4337]" : "bg-[#196b4f]"}`}
                      >
                        {practising === question.id ? (
                          <Square fill="currentColor" />
                        ) : (
                          <Mic />
                        )}
                        {practising === question.id
                          ? hi
                            ? "रोकें"
                            : "Stop"
                          : hi
                            ? "जवाब बोलें"
                            : "Answer by voice"}
                      </Button>
                      <Button
                        disabled={!answer.trim() || evaluating === question.id}
                        onClick={() => evaluate(question)}
                        variant="outline"
                        className="min-h-10 rounded-xl border-[#bfd2c3] bg-white text-[#315648]"
                      >
                        {evaluating === question.id ? (
                          <LoaderCircle className="animate-spin" />
                        ) : (
                          <Check />
                        )}
                        {hi ? "जवाब जाँचें" : "Evaluate answer"}
                      </Button>
                    </div>
                    {evaluation && (
                      <div className="mt-4 rounded-2xl border border-[#d5e2d7] bg-[#f9fbf8] p-4">
                        <div className="flex items-center justify-between gap-3">
                          <p className="font-black text-[#2f5a41]">
                            {hi
                              ? "जवाब की content feedback"
                              : "Answer-content feedback"}
                          </p>
                          {evaluation.score !== undefined && (
                            <span className="rounded-full bg-[#e4f0de] px-3 py-1 text-xs font-black text-[#39703c]">
                              {evaluation.score}/100
                            </span>
                          )}
                        </div>
                        <p className="mt-2 text-sm leading-6 text-[#526b61]">
                          {hi
                            ? evaluation.concise_feedback_hi
                            : evaluation.concise_feedback}
                        </p>
                        {(hi
                          ? evaluation.strengths_hi
                          : evaluation.strengths
                        ).length > 0 && (
                          <ul className="mt-3 space-y-1 text-xs text-[#3f6553]">
                            {(hi
                              ? evaluation.strengths_hi
                              : evaluation.strengths
                            ).map((item) => <li key={item}>✓ {item}</li>)}
                          </ul>
                        )}
                        {(hi
                          ? evaluation.missing_points_hi
                          : evaluation.missing_points
                        ).length > 0 && (
                          <ul className="mt-3 space-y-1 text-xs text-[#795d2f]">
                            {(hi
                              ? evaluation.missing_points_hi
                              : evaluation.missing_points
                            ).map((item) => <li key={item}>• {item}</li>)}
                          </ul>
                        )}
                        <p className="mt-3 rounded-xl bg-white p-3 text-sm leading-6 text-[#38564b]">
                          <strong>
                            {hi ? "बेहतर रूप:" : "Improved version:"}
                          </strong>{" "}
                          {hi
                            ? evaluation.improved_answer_hi
                            : evaluation.improved_answer}
                        </p>
                        <p className="mt-2 text-[11px] text-[#7b8983]">
                          {hi
                            ? "सिर्फ लिखे/बोले शब्दों की जाँच—accent, भावना या व्यक्तित्व की नहीं।"
                            : "Content only—never accent, emotion, personality, or vocal confidence."}
                        </p>
                        <Button
                          onClick={() => {
                            setEvaluations((current) => {
                              const next = { ...current };
                              delete next[question.id];
                              return next;
                            });
                            setAnswers((current) => ({
                              ...current,
                              [question.id]: "",
                            }));
                          }}
                          variant="ghost"
                          className="mt-2 h-9 rounded-lg text-[#196b4f]"
                        >
                          <RotateCcw />
                          {hi ? "फिर कोशिश" : "Try again"}
                        </Button>
                      </div>
                    )}
                  </div>
                )}
              </article>
            );
          })}
        </main>
        <aside className="space-y-4 lg:sticky lg:top-24 lg:self-start">
          <section className="rounded-[24px] border border-[#d9e2da] bg-white p-5">
            <h2 className="flex items-center gap-2 font-black"><BookOpenText className="size-5 text-[#196b4f]" />{hi ? "और सीखें" : "Keep learning"}</h2>
            <p className="mt-2 text-xs leading-5 text-[#65776f]">{hi ? "बाहरी संसाधन; किसी कोर्स या नौकरी की गारंटी नहीं।" : "External resources; no course or job is guaranteed."}</p>
            <div className="mt-4 space-y-2">
              {resources.sites.map((resource) => (
                <a key={resource.title} href={resource.url} target="_blank" rel="noreferrer noopener" className="flex items-start justify-between gap-2 rounded-xl border border-[#dfe7e0] bg-[#f9fbf9] p-3 hover:border-[#b8d3bd]">
                  <span><strong className="block text-sm text-[#23483d]">{resource.title}</strong><span className="mt-1 block text-xs text-[#62756d]">{hi ? resource.hi : resource.en}</span></span><ExternalLink className="size-4 shrink-0 text-[#196b4f]" />
                </a>
              ))}
            </div>
            <h3 className="mt-5 flex items-center gap-2 text-sm font-black text-[#23483d]"><PlayCircle className="size-4" />{hi ? "वीडियो खोजें" : "Explore videos"}</h3>
            <div className="mt-3 space-y-2">
              {resources.videos.map((resource) => (
                <a key={resource.title} href={resource.url} target="_blank" rel="noreferrer noopener" className="flex items-center justify-between gap-2 rounded-xl border border-[#dfe7e0] bg-[#f9fbf9] p-3 text-sm font-bold text-[#23483d] hover:border-[#b8d3bd]">
                  {hi ? resource.titleHi : resource.title}<ExternalLink className="size-4 shrink-0 text-[#196b4f]" />
                </a>
              ))}
            </div>
          </section>
          <section className="rounded-[24px] border border-[#d9e2da] bg-white p-5">
            <h2 className="font-black">
              {hi ? "आपकी तैयारी" : "Your preparation"}
            </h2>
            <div className="mt-5">
              <div className="flex justify-between text-xs font-bold text-[#5c7268]">
                <span>{hi ? "जाँचे हुए जवाब" : "Answers evaluated"}</span>
                <span>{reviewed}/5</span>
              </div>
              <div className="mt-2 h-2 overflow-hidden rounded-full bg-[#e7ece8]">
                <div
                  className="h-full rounded-full bg-[#196b4f] transition-all"
                  style={{ width: `${(reviewed / 5) * 100}%` }}
                />
              </div>
            </div>
          </section>
          <section className="rounded-[24px] border border-[#ead7aa] bg-[#fff8e5] p-5">
            <h3 className="font-black text-[#604d25]">
              {hi ? "इंटरव्यू में 3 बातें" : "Three interview habits"}
            </h3>
            <ul className="mt-3 space-y-3 text-sm leading-6 text-[#72623e]">
              <li className="flex gap-2">
                <Check className="mt-1 size-4 shrink-0 text-[#64863f]" />
                {hi
                  ? "धीरे और अपनी भाषा में साफ़ बोलें"
                  : "Speak slowly and clearly in your own language"}
              </li>
              <li className="flex gap-2">
                <Check className="mt-1 size-4 shrink-0 text-[#64863f]" />
                {hi
                  ? "सिर्फ अपना सच्चा अनुभव बताएँ"
                  : "Use only your real experience"}
              </li>
              <li className="flex gap-2">
                <Check className="mt-1 size-4 shrink-0 text-[#64863f]" />
                {hi
                  ? "तकनीकी जवाब में safety पहले रखें"
                  : "Put safety first in technical answers"}
              </li>
            </ul>
          </section>
          <Button
            onClick={onComplete}
            className="min-h-12 w-full rounded-xl bg-[#196b4f] font-black"
          >
            <Check />
            {hi ? "तैयारी पूरी करें" : "Finish preparation"}
          </Button>
        </aside>
      </div>
    </div>
  );
}
