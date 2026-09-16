import Anthropic from "@anthropic-ai/sdk";
import type { z } from "zod";

export const isClaudeConfigured = () => Boolean(process.env.ANTHROPIC_API_KEY && process.env.ANTHROPIC_MODEL);

export function parseClaudeJson<T>(text: string, schema: z.ZodType<T>): T {
  const fenced = text.match(/```(?:json)?\s*([\s\S]*?)```/i)?.[1];
  const candidate = (fenced || text).trim();
  const start = candidate.indexOf("{");
  const end = candidate.lastIndexOf("}");
  if (start < 0 || end < start) throw new Error("Claude did not return a JSON object");
  return schema.parse(JSON.parse(candidate.slice(start, end + 1)));
}

export async function claudeJson<T>({
  system,
  prompt,
  schema,
  maxTokens = 1800,
}: {
  system: string;
  prompt: string;
  schema: z.ZodType<T>;
  maxTokens?: number;
}): Promise<T | null> {
  if (!isClaudeConfigured()) return null;
  const client = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY, timeout: 20_000, maxRetries: 1 });
  const message = await client.messages.create({
    model: process.env.ANTHROPIC_MODEL!,
    max_tokens: maxTokens,
    temperature: 0,
    system,
    messages: [{ role: "user", content: prompt }],
  });
  const text = message.content.filter((block) => block.type === "text").map((block) => block.text).join("\n");
  return parseClaudeJson(text, schema);
}
