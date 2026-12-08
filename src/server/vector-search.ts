import "server-only";

import { Types } from "mongoose";

import { env } from "@/lib/env";
import { Chunk } from "@/models/Chunk";
import { dot } from "@/server/embeddings";

export type VectorHit = {
  itemId: string;
  index: number;
  text: string;
  /** Cosine similarity in [-1, 1]. */
  score: number;
};

type AtlasRow = { itemId: Types.ObjectId; index: number; text: string; score: number };

async function atlasSearch(userId: string, queryVector: number[], k: number): Promise<VectorHit[]> {
  const rows = await Chunk.aggregate<AtlasRow>([
    {
      $vectorSearch: {
        index: env.ATLAS_VECTOR_INDEX,
        path: "embedding",
        queryVector,
        numCandidates: k * 10,
        limit: k,
        filter: { userId },
      },
    },
    { $project: { _id: 0, itemId: 1, index: 1, text: 1, score: { $meta: "vectorSearchScore" } } },
  ]);
  // Atlas reports cosine as (1 + cos) / 2; map it back so thresholds match the local backend.
  return rows.map((row) => ({ itemId: String(row.itemId), index: row.index, text: row.text, score: row.score * 2 - 1 }));
}

type LocalRow = { itemId: Types.ObjectId; index: number; text: string; embedding: number[] };

/**
 * Brute-force cosine similarity over the user's chunks. Vectors are stored
 * normalized, so a dot product is the cosine. Fine for demo-sized nests.
 */
async function localSearch(userId: string, queryVector: number[], k: number): Promise<VectorHit[]> {
  const rows = await Chunk.find({ userId }, { _id: 0, itemId: 1, index: 1, text: 1, embedding: 1 }).lean<LocalRow[]>();
  return rows
    .map((row) => ({ itemId: String(row.itemId), index: row.index, text: row.text, score: dot(queryVector, row.embedding) }))
    .sort((a, b) => b.score - a.score)
    .slice(0, k);
}

/** Top-k most similar chunks for this user. */
export async function vectorSearch(
  userId: string,
  queryVector: number[],
  k: number,
  options: { excludeItemId?: string } = {},
): Promise<VectorHit[]> {
  const extra = options.excludeItemId ? 10 : 0;
  const hits =
    env.vectorBackend === "atlas"
      ? await atlasSearch(userId, queryVector, k + extra)
      : await localSearch(userId, queryVector, k + extra);
  return hits.filter((hit) => hit.itemId !== options.excludeItemId).slice(0, k);
}

/** Collapses chunk hits to one entry per save, keeping the best chunk. */
export function bestChunkPerItem(hits: VectorHit[]): VectorHit[] {
  const best = new Map<string, VectorHit>();
  for (const hit of hits) {
    const current = best.get(hit.itemId);
    if (!current || hit.score > current.score) best.set(hit.itemId, hit);
  }
  return [...best.values()].sort((a, b) => b.score - a.score);
}
