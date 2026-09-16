import { getCandidate } from "@/data/candidates";
import { extractedToCandidate } from "@/lib/backend-client";
import type { UserProfile } from "@/lib/backend/types";
import type { ClarificationQuestion } from "@/lib/backend/types";
import type { ProfileExtractor } from "@/lib/ai/types";
import { apiUrl } from "@/lib/api-url";

export const profileExtractor: ProfileExtractor = {
  async extract(request) {
    const explicitDemo = request.demoCandidateId ? getCandidate(request.demoCandidateId) : undefined;
    const response = await fetch(apiUrl("/api/profile/extract"), { method: "POST", headers: { "content-type": "application/json" }, cache: "no-store", body: JSON.stringify({ transcript: request.transcript }) });
    if (!response.ok) {
      const result = await response.json().catch(() => ({})) as { error?: string };
      throw new Error(result.error || "Profile extraction failed");
    }
    const result = await response.json() as { profile: UserProfile; provider: "claude" | "deterministic"; clarification?: ClarificationQuestion | null; notice?: string };
    return {
      profile: extractedToCandidate(result.profile, request.transcript, result.clarification, explicitDemo),
      provider: result.provider,
      notice: result.notice || (result.provider === "claude" ? "Claude extracted the evidence-backed profile; eligibility remains deterministic." : "Private deterministic extraction is active; no transcript left this server."),
    };
  },
};
