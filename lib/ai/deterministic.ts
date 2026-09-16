export const DETERMINISTIC_PROVIDER = "deterministic" as const;

export function confidencePercent(confidence: "high" | "medium" | "low") {
  return confidence === "high" ? 92 : confidence === "medium" ? 76 : 58;
}
