import "server-only";

import { ApiError, GoogleGenAI } from "@google/genai";

import { env } from "@/lib/env";

const globalForGemini = globalThis as typeof globalThis & { __memnestGemini?: GoogleGenAI };

/** The shared Gemini client, or null when GEMINI_API_KEY isn't set (AI off). */
export function getGemini(): GoogleGenAI | null {
  if (!env.GEMINI_API_KEY) return null;
  globalForGemini.__memnestGemini ??= new GoogleGenAI({ apiKey: env.GEMINI_API_KEY });
  return globalForGemini.__memnestGemini;
}

export function isAiEnabled(): boolean {
  return env.aiEnabled;
}

function isTransient(error: unknown): boolean {
  if (error instanceof ApiError) return error.status === 429 || error.status >= 500;
  // Network-level failures (socket resets, DNS hiccups) are worth another try.
  return error instanceof TypeError;
}

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/** Retries 429/5xx and network errors with exponential backoff (max 3 attempts). */
export async function withRetry<T>(fn: () => Promise<T>, attempts = 3): Promise<T> {
  let lastError: unknown;
  for (let attempt = 0; attempt < attempts; attempt++) {
    try {
      return await fn();
    } catch (error) {
      lastError = error;
      if (!isTransient(error) || attempt === attempts - 1) break;
      // Rate limits (429) need a longer pause than transient server errors.
      const base = error instanceof ApiError && error.status === 429 ? 4000 : 600;
      await sleep(base * 2 ** attempt + Math.random() * 300);
    }
  }
  throw lastError;
}
