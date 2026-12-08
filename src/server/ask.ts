import "server-only";

import { Types } from "mongoose";

import { NOT_FOUND_ANSWER } from "@/lib/constants";
import type { AskSource } from "@/lib/types";
import { displayTitle } from "@/lib/utils";
import { Chunk } from "@/models/Chunk";
import { Item } from "@/models/Item";
import { embedQuery } from "@/server/embeddings";
import { findCardsByIds } from "@/server/items";
import { RRF_K, keywordSearch, queryTerms } from "@/server/search";
import type { LeanItemWithTags } from "@/server/serialize";
import { collapseWhitespace, truncate } from "@/server/text";
import { vectorSearch } from "@/server/vector-search";

const VECTOR_K = 12;
const MIN_CONTEXT_SIMILARITY = 0.58;
const MAX_CONTEXT_CHUNKS = 8;
const MAX_CHUNKS_PER_ITEM = 2;

type Candidate = { itemId: string; index: number; text: string; score: number };

export type AskContext = { sources: AskSource[]; prompt: string };

function overlap(text: string, terms: string[]): number {
  const lower = text.toLowerCase();
  return terms.reduce((total, term) => total + (lower.includes(term) ? 1 : 0), 0);
}

/** Picks the chunk of a keyword-matched save that shares the most words with the question. */
async function bestChunksForKeywordHits(userId: string, items: LeanItemWithTags[], terms: string[]): Promise<Candidate[]> {
  if (items.length === 0) return [];
  const ids = items.map((item) => item._id);
  const chunks = await Chunk.find({ userId, itemId: { $in: ids } }, { itemId: 1, index: 1, text: 1 }).lean<
    { itemId: Types.ObjectId; index: number; text: string }[]
  >();
  const byItem = new Map<string, { index: number; text: string }[]>();
  for (const chunk of chunks) {
    const key = String(chunk.itemId);
    byItem.set(key, [...(byItem.get(key) ?? []), { index: chunk.index, text: chunk.text }]);
  }
  return items.map((item) => {
    const id = String(item._id);
    const own = byItem.get(id) ?? [];
    if (own.length === 0) {
      const fallback = [item.title, item.ogTitle, item.content || item.excerpt].filter(Boolean).join("\n\n");
      return { itemId: id, index: -1, text: truncate(fallback, 1600), score: 0 };
    }
    const best = own.reduce((a, b) => (overlap(b.text, terms) > overlap(a.text, terms) ? b : a));
    return { itemId: id, index: best.index, text: best.text, score: 0 };
  });
}

/** Retrieves, fuses and numbers the sources for a question. */
export async function buildAskContext(userId: string, question: string): Promise<AskContext> {
  const terms = queryTerms(question);
  const [vector, keywordHits] = await Promise.all([embedQuery(question), keywordSearch(userId, question, {}, 8, { minTextScore: 1 })]);
  const vectorHits = (await vectorSearch(userId, vector, VECTOR_K)).filter((h) => h.score >= MIN_CONTEXT_SIMILARITY);

  const keywordItems = await Item.find({ _id: { $in: keywordHits.map((h) => h.item._id) }, userId }, { content: 1, excerpt: 1, title: 1, ogTitle: 1 })
    .lean<LeanItemWithTags[]>();
  const keywordCandidates = await bestChunksForKeywordHits(userId, keywordItems, terms);
  // Keep keyword rank order.
  const keywordOrder = new Map(keywordHits.map((h, rank) => [String(h.item._id), rank]));
  keywordCandidates.sort((a, b) => (keywordOrder.get(a.itemId) ?? 99) - (keywordOrder.get(b.itemId) ?? 99));

  // Reciprocal Rank Fusion at the chunk level.
  const fused = new Map<string, Candidate>();
  const add = (candidate: Candidate, rank: number) => {
    const key = `${candidate.itemId}:${candidate.index}`;
    const existing = fused.get(key);
    const rrf = 1 / (RRF_K + rank + 1);
    if (existing) existing.score += rrf;
    else fused.set(key, { ...candidate, score: rrf });
  };
  vectorHits.forEach((hit, rank) => add({ itemId: hit.itemId, index: hit.index, text: hit.text, score: 0 }, rank));
  keywordCandidates.forEach((candidate, rank) => add(candidate, rank));

  const ranked = [...fused.values()].sort((a, b) => b.score - a.score);
  const perItem = new Map<string, number>();
  const selected: Candidate[] = [];
  for (const candidate of ranked) {
    const used = perItem.get(candidate.itemId) ?? 0;
    if (used >= MAX_CHUNKS_PER_ITEM) continue;
    perItem.set(candidate.itemId, used + 1);
    selected.push(candidate);
    if (selected.length >= MAX_CONTEXT_CHUNKS) break;
  }

  const items = await findCardsByIds(userId, [...new Set(selected.map((c) => c.itemId))]);
  const itemById = new Map(items.map((item) => [String(item._id), item]));

  // Number distinct saves in order of relevance.
  const numberOf = new Map<string, number>();
  const sources: AskSource[] = [];
  const blocks = new Map<number, string[]>();
  for (const candidate of selected) {
    const item = itemById.get(candidate.itemId);
    if (!item) continue;
    let n = numberOf.get(candidate.itemId);
    if (!n) {
      n = numberOf.size + 1;
      numberOf.set(candidate.itemId, n);
      sources.push({
        n,
        itemId: candidate.itemId,
        title: displayTitle({
          title: item.title ?? null,
          ogTitle: item.ogTitle ?? null,
          type: item.type,
          excerpt: item.excerpt ?? "",
          sourceUrl: item.sourceUrl ?? null,
        }),
        siteName: item.siteName ?? null,
        type: item.type as AskSource["type"],
        mediaType: (item.mediaType ?? null) as AskSource["mediaType"],
        snippet: truncate(collapseWhitespace(candidate.text), 220),
      });
      blocks.set(n, []);
    }
    blocks.get(n)!.push(candidate.text);
  }

  const sourceText = sources
    .map((source) => {
      const kind = source.type === "note" ? "note" : `link${source.siteName ? ` from ${source.siteName}` : ""}`;
      return `[${source.n}] "${source.title}" (${kind})\n${blocks.get(source.n)!.join("\n…\n")}`;
    })
    .join("\n\n---\n\n");

  return {
    sources,
    prompt: `Sources from the user's nest:\n\n${sourceText}\n\n===\n\nQuestion: ${question}`,
  };
}

export const ASK_SYSTEM_INSTRUCTION = [
  "You answer questions about the user's own saved notes and links (their \"nest\").",
  "Rules:",
  "1. Answer ONLY with information stated in the numbered sources. Never add outside knowledge, even if you know the topic well.",
  "2. Cite every claim inline with its source number in square brackets, e.g. [2]. Cite several like [1][3].",
  `3. If the sources don't contain the answer, reply exactly with: ${NOT_FOUND_ANSWER} and nothing else.`,
  "4. Be concise: a few sentences or a short list using \"- \" bullets. Plain text, no headings, no bold.",
  "5. Speak to the user about their saves (\"you saved\", \"your note\"), not about \"sources\".",
].join("\n");

const CITATION = /\[(\d+(?:\s*,\s*\d+)*)\]/g;

/** Removes [n] markers that don't match a provided source; keeps valid ones in [a][b] form. */
export function stripInvalidCitations(text: string, validCount: number): string {
  return text.replace(CITATION, (_match, group: string) => {
    const valid = group
      .split(",")
      .map((n) => Number(n.trim()))
      .filter((n) => Number.isInteger(n) && n >= 1 && n <= validCount);
    return valid.map((n) => `[${n}]`).join("");
  });
}

/**
 * Streams text through citation verification. Holds back a trailing partial
 * "[12" until it can tell whether it's a complete marker.
 */
export class CitationFilter {
  private pending = "";
  constructor(private readonly validCount: number) {}

  push(text: string): string {
    this.pending += text;
    const open = this.pending.lastIndexOf("[");
    let emitUpTo = this.pending.length;
    if (open !== -1 && !this.pending.slice(open).includes("]") && this.pending.length - open < 16) {
      emitUpTo = open;
    }
    const ready = this.pending.slice(0, emitUpTo);
    this.pending = this.pending.slice(emitUpTo);
    return stripInvalidCitations(ready, this.validCount);
  }

  flush(): string {
    const rest = stripInvalidCitations(this.pending, this.validCount);
    this.pending = "";
    return rest;
  }
}

export function isNotFoundAnswer(answer: string): boolean {
  const normalized = answer.toLowerCase().replace(/[’']/g, "'").trim();
  return normalized.length < 120 && (normalized.includes("couldn't find that in your nest") || normalized.includes("could not find that in your nest"));
}
