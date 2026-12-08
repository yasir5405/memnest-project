import "server-only";

import { z } from "zod";

import { env } from "@/lib/env";
import { getGemini, withRetry } from "@/server/gemini";
import { truncate } from "@/server/text";

const TEMPERATURE = 0.2;

/** Short, clean title for a note, or null on any failure. */
export async function generateTitle(text: string): Promise<string | null> {
  const ai = getGemini();
  if (!ai) return null;
  try {
    const response = await withRetry(() =>
      ai.models.generateContent({
        model: env.GEMINI_CHAT_MODEL,
        contents: `Write a 3–7 word title for this note. Return only the title, no quotes.\n\nNote:\n${truncate(text, 6000)}`,
        config: { temperature: TEMPERATURE },
      }),
    );
    const raw = (response.text ?? "").split("\n").find((line) => line.trim()) ?? "";
    const title = raw
      .trim()
      .replace(/^(title:\s*)/i, "")
      .replace(/^[#*\s]+/, "")
      .replace(/^["'“”‘’`]+|["'“”‘’`]+$/g, "")
      .replace(/[*_]+/g, "")
      .trim();
    return title ? truncate(title, 80) : null;
  } catch (error) {
    console.error("[llm] generateTitle failed:", error);
    return null;
  }
}

const tagResponseSchema = z.object({ tags: z.array(z.string()).max(10) });

function cleanTag(tag: string): string {
  return tag
    .toLowerCase()
    .replace(/^#/, "")
    .replace(/[^\p{L}\p{N}\s-]/gu, "")
    .replace(/\s+/g, " ")
    .trim()
    .split(" ")
    .slice(0, 2)
    .join(" ")
    .slice(0, 32);
}

/** Up to 3 lowercase tags, preferring the user's existing ones. Null on failure. */
export async function suggestTags(text: string, existingTags: string[]): Promise<string[] | null> {
  const ai = getGemini();
  if (!ai) return null;
  const prompt = [
    "Suggest up to 3 tags for filing this saved note or link.",
    "Rules:",
    "- Prefer tags from the existing list when they fit.",
    "- Only invent a new tag if none of the existing ones fit and the topic is clearly distinct.",
    "- Tags are lowercase, 1–2 words each, no # symbol.",
    "- Fewer is better than vague. Return an empty list if nothing fits.",
    "",
    `Existing tags: ${existingTags.length ? existingTags.join(", ") : "(none yet)"}`,
    "",
    "Content:",
    truncate(text, 6000),
  ].join("\n");

  try {
    const response = await withRetry(() =>
      ai.models.generateContent({
        model: env.GEMINI_CHAT_MODEL,
        contents: prompt,
        config: {
          temperature: TEMPERATURE,
          responseMimeType: "application/json",
          responseJsonSchema: {
            type: "object",
            properties: { tags: { type: "array", items: { type: "string" }, maxItems: 3 } },
            required: ["tags"],
          },
        },
      }),
    );
    const raw = (response.text ?? "").trim();
    const json = raw.match(/\{[\s\S]*\}/)?.[0];
    if (!json) return null;
    const parsed = tagResponseSchema.safeParse(JSON.parse(json));
    if (!parsed.success) return null;
    const unique = [...new Set(parsed.data.tags.map(cleanTag).filter(Boolean))];
    return unique.slice(0, 3);
  } catch (error) {
    console.error("[llm] suggestTags failed:", error);
    return null;
  }
}

/** Streams generated text chunks. Throws if the model can't be reached. */
export async function* streamAnswer(systemInstruction: string, prompt: string): AsyncGenerator<string> {
  const ai = getGemini();
  if (!ai) throw new Error("AI is off");
  const stream = await withRetry(() =>
    ai.models.generateContentStream({
      model: env.GEMINI_CHAT_MODEL,
      contents: prompt,
      config: { systemInstruction, temperature: TEMPERATURE, maxOutputTokens: 8192 },
    }),
  );
  for await (const chunk of stream) {
    const text = chunk.text;
    if (text) yield text;
  }
}
