import "server-only";

import type { Types } from "mongoose";

import { env } from "@/lib/env";
import { Chunk } from "@/models/Chunk";
import { getGemini, withRetry } from "@/server/gemini";

export type EmbedTask = "RETRIEVAL_DOCUMENT" | "RETRIEVAL_QUERY";

const CHUNK_WORDS = 220;
const CHUNK_OVERLAP = 40;
const BATCH_SIZE = 16;
const MAX_CONCURRENCY = 4;

/** Scales a vector to unit length so a dot product equals cosine similarity. */
export function l2normalize(vector: number[]): number[] {
  let sum = 0;
  for (const value of vector) sum += value * value;
  const norm = Math.sqrt(sum);
  if (!norm) return vector.map(() => 0);
  return vector.map((value) => value / norm);
}

export function dot(a: number[], b: number[]): number {
  const n = Math.min(a.length, b.length);
  let total = 0;
  for (let i = 0; i < n; i++) total += a[i]! * b[i]!;
  return total;
}

/** Word-based chunks of ~220 words with a 40-word overlap. Short text yields one chunk. */
export function chunkText(text: string, size = CHUNK_WORDS, overlap = CHUNK_OVERLAP): string[] {
  const words = text.split(/\s+/).filter(Boolean);
  if (words.length === 0) return [];
  if (words.length <= size) return [words.join(" ")];
  const chunks: string[] = [];
  const step = size - overlap;
  for (let start = 0; start < words.length; start += step) {
    chunks.push(words.slice(start, start + size).join(" "));
    if (start + size >= words.length) break;
  }
  return chunks;
}

/** The text we index for a save: title + page title + content, skipping empties and duplicates. */
export function embeddingTextFor(item: { title?: string | null; ogTitle?: string | null; content?: string | null }): string {
  const parts: string[] = [];
  for (const part of [item.title, item.ogTitle, item.content]) {
    const value = part?.trim();
    if (value && !parts.includes(value)) parts.push(value);
  }
  return parts.join("\n\n");
}

async function embedBatch(texts: string[], taskType: EmbedTask): Promise<number[][]> {
  const ai = getGemini();
  if (!ai) throw new Error("AI is off");
  const response = await withRetry(() =>
    ai.models.embedContent({
      model: env.GEMINI_EMBEDDING_MODEL,
      contents: texts,
      config: { taskType, outputDimensionality: env.EMBEDDING_DIMENSIONS },
    }),
  );
  const embeddings = response.embeddings ?? [];
  if (embeddings.length !== texts.length) {
    throw new Error(`Expected ${texts.length} embeddings, got ${embeddings.length}`);
  }
  return embeddings.map((embedding) => {
    const values = embedding.values ?? [];
    if (values.length !== env.EMBEDDING_DIMENSIONS) {
      throw new Error(`Embedding has ${values.length} dimensions, expected ${env.EMBEDDING_DIMENSIONS}`);
    }
    return l2normalize(values);
  });
}

/** Embeds many texts: batched requests, at most 4 in flight, every vector L2-normalized. */
export async function embedTexts(texts: string[], taskType: EmbedTask): Promise<number[][]> {
  const batches: string[][] = [];
  for (let i = 0; i < texts.length; i += BATCH_SIZE) batches.push(texts.slice(i, i + BATCH_SIZE));

  const results: number[][][] = new Array(batches.length);
  let next = 0;
  async function worker() {
    while (next < batches.length) {
      const index = next++;
      results[index] = await embedBatch(batches[index]!, taskType);
    }
  }
  await Promise.all(Array.from({ length: Math.min(MAX_CONCURRENCY, batches.length) }, worker));
  return results.flat();
}

export async function embedQuery(text: string): Promise<number[]> {
  const [vector] = await embedTexts([text], "RETRIEVAL_QUERY");
  if (!vector) throw new Error("No embedding returned");
  return vector;
}

/** Re-chunks and re-embeds a save, replacing its existing chunks. */
export async function replaceItemChunks(item: {
  _id: Types.ObjectId;
  userId: string;
  title?: string | null;
  ogTitle?: string | null;
  content?: string | null;
}): Promise<number> {
  const chunks = chunkText(embeddingTextFor(item));
  const vectors = chunks.length ? await embedTexts(chunks, "RETRIEVAL_DOCUMENT") : [];
  await Chunk.deleteMany({ itemId: item._id, userId: item.userId });
  if (chunks.length) {
    await Chunk.insertMany(
      chunks.map((text, index) => ({ userId: item.userId, itemId: item._id, index, text, embedding: vectors[index]! })),
    );
  }
  return chunks.length;
}
