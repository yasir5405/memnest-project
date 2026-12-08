/**
 * Seeds the demo account with ~18 realistic saves and runs the full
 * processing pipeline on each one.
 *
 *   pnpm seed
 *
 * Runs with tsx under the `react-server` condition so server-only modules load.
 */
import mongoose from "mongoose";

import { createAuth } from "@/lib/auth";
import { DEMO_ACCOUNT, type TagColor } from "@/lib/constants";
import { connectDB, getMongoClient } from "@/lib/db";
import { env } from "@/lib/env";
import { Chunk } from "@/models/Chunk";
import { Item } from "@/models/Item";
import { Tag } from "@/models/Tag";
import { processItem } from "@/server/process-item";
import { makeExcerpt } from "@/server/text";
import { siteNameFromUrl } from "@/lib/utils";
import { guessMediaType } from "@/server/enrich";

type SeedItem =
  | { type: "note"; title?: string; content: string; tags?: string[]; pinned?: boolean; daysAgo: number }
  | { type: "link"; url: string; tags?: string[]; pinned?: boolean; daysAgo: number };

const TAGS: { name: string; color: TagColor }[] = [
  { name: "games", color: "plum" },
  { name: "ai", color: "sky" },
  { name: "food", color: "clay" },
  { name: "ideas", color: "sand" },
  { name: "reading", color: "sage" },
];

const ITEMS: SeedItem[] = [
  {
    type: "note",
    title: "Why Hyrule feels alive",
    tags: ["games"],
    pinned: true,
    daysAgo: 1,
    content:
      "Finally put my finger on why that Switch adventure about the hero in the green tunic hooked me so hard. The map never tells you where to go. You see a strange rock formation on the horizon, climb anything, glide off a cliff, and the world rewards curiosity instead of checklists. Physics and chemistry systems (fire spreads on grass, metal attracts lightning, wind lifts you) mean puzzles have many answers. The towers reveal terrain but not markers, so you still read the landscape yourself. Ruins, shrines and koroks are placed where your eye naturally drifts. Lesson for anything I design: make the space legible, then get out of the player's way.",
  },
  {
    type: "note",
    title: "RAG architecture notes",
    tags: ["ai"],
    pinned: true,
    daysAgo: 2,
    content:
      "Retrieval-augmented generation in practice: 1) chunk documents (200-300 words with overlap so ideas aren't cut in half), 2) embed each chunk and store vectors with metadata, 3) at query time embed the question with a query task type, 4) hybrid retrieval: BM25/keyword plus vector similarity merged with reciprocal rank fusion, 5) rerank and keep the top 6-8 chunks, max 2 per document for diversity, 6) prompt the model to answer ONLY from those sources and cite them inline. Normalize vectors if you truncate embedding dimensions. Evaluate with a small golden set of questions; most failures are retrieval failures, not generation failures.",
  },
  {
    type: "note",
    title: "Miso butter pasta idea",
    tags: ["food"],
    daysAgo: 3,
    content:
      "Weeknight recipe idea: white miso + butter emulsified with pasta water, a squeeze of lemon, black pepper, then toss with spaghetti and wilted spinach. Top with toasted panko and nori strips. Maybe add mushrooms seared hard in a dry pan first. Try it with udon too.",
  },
  {
    type: "note",
    content:
      "\"We are what we repeatedly do. Excellence, then, is not an act, but a habit.\" Will Durant summarizing Aristotle, from The Story of Philosophy. Good reminder that systems beat bursts of motivation.",
    tags: ["reading"],
    daysAgo: 5,
  },
  {
    type: "note",
    title: "Startup idea: receipts that file themselves",
    tags: ["ideas"],
    daysAgo: 6,
    content:
      "Freelancers lose hours every quarter chasing receipts. A phone app where you forward or photograph a receipt and it extracts vendor, amount, tax and category, matches it to the bank transaction, and exports a clean CSV for the accountant. Wedge: a dead-simple email address per user. Monetize per seat for accountants who manage many clients.",
  },
  {
    type: "note",
    content:
      "Gym log: squat 5x5 at 85 kg, felt solid, depth good. Bench 3x8 at 62.5 kg, last set slow. Deadlift single at 120 kg. Bodyweight 74.2 kg. Next week: add 2.5 kg to squat, deload bench, more sleep before leg day.",
    daysAgo: 4,
  },
  {
    type: "note",
    title: "Lisbon trip plan",
    daysAgo: 8,
    content:
      "Four days in Lisbon in April. Day 1: Alfama walk, Miradouro da Senhora do Monte at sunset. Day 2: Belém, pastéis at the original bakery, MAAT museum. Day 3: day trip to Sintra, Pena Palace early before the crowds. Day 4: LX Factory, Time Out Market, fado night in Bairro Alto. Book the Sintra train tickets ahead and bring comfortable shoes for the hills.",
  },
  {
    type: "note",
    content: "half-thought: what if notes decayed unless you touched them, like a garden that needs tending?",
    tags: ["ideas"],
    daysAgo: 0,
  },
  {
    type: "note",
    title: "Sourdough schedule that works",
    tags: ["food"],
    daysAgo: 10,
    content:
      "Feed starter at 9pm, mix dough at 9am (75% hydration, 2% salt), four sets of stretch and folds 30 minutes apart, bulk until about 50% risen, shape, cold retard in the fridge overnight, bake at 250°C in a Dutch oven: 20 minutes lid on, 20 minutes lid off.",
  },
  {
    type: "note",
    title: "Embedding dimensions trade-off",
    tags: ["ai"],
    daysAgo: 12,
    content:
      "Matryoshka-style embeddings let you truncate vectors (3072 to 768) with a small quality loss and a big storage win. Always L2-normalize after truncation or cosine scores drift. For a personal knowledge base, 768 dims and brute-force similarity are fine until tens of thousands of chunks; then move to an ANN index like Atlas Vector Search.",
  },
  {
    type: "note",
    content:
      "Book list for the winter: Piranesi by Susanna Clarke, The Mountain in the Sea by Ray Nayler, Four Thousand Weeks by Oliver Burkeman, and re-read Thinking in Systems by Donella Meadows.",
    tags: ["reading"],
    daysAgo: 14,
  },
  {
    type: "note",
    title: "Design principle: calm software",
    tags: ["ideas"],
    daysAgo: 16,
    content:
      "Software that respects attention: no badges unless something needs you, defaults that do the right thing, undo instead of confirm dialogs where possible, and empty states that teach. The best tools feel like a quiet room, not a slot machine.",
  },
  { type: "link", url: "https://en.wikipedia.org/wiki/Retrieval-augmented_generation", tags: ["ai", "reading"], daysAgo: 2 },
  { type: "link", url: "https://www.youtube.com/watch?v=aircAruvnKk", tags: ["ai"], daysAgo: 7 },
  { type: "link", url: "https://developer.mozilla.org/en-US/docs/Web/CSS/CSS_grid_layout", daysAgo: 9 },
  { type: "link", url: "https://paulgraham.com/greatwork.html", tags: ["reading"], daysAgo: 11 },
  { type: "link", url: "https://x.com/jack/status/20", daysAgo: 13 },
  { type: "link", url: "https://en.wikipedia.org/wiki/The_Legend_of_Zelda:_Breath_of_the_Wild", tags: ["games"], daysAgo: 15 },
];

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

async function main() {
  await connectDB();
  const auth = createAuth();
  const ctx = await auth.$context;

  // Reset the demo user (and everything they own).
  const existing = await ctx.internalAdapter.findUserByEmail(DEMO_ACCOUNT.email);
  if (existing) {
    const oldId = existing.user.id;
    await Promise.all([Item.deleteMany({ userId: oldId }), Chunk.deleteMany({ userId: oldId }), Tag.deleteMany({ userId: oldId })]);
    await ctx.internalAdapter.deleteUserSessions(oldId);
    await ctx.internalAdapter.deleteAccounts(oldId);
    await ctx.internalAdapter.deleteUser(oldId);
    console.log("• Reset existing demo account");
  }

  await auth.api.signUpEmail({
    body: { name: DEMO_ACCOUNT.name, email: DEMO_ACCOUNT.email, password: DEMO_ACCOUNT.password },
  });
  const created = await ctx.internalAdapter.findUserByEmail(DEMO_ACCOUNT.email);
  if (!created) throw new Error("Demo user was not created");
  const userId = created.user.id;
  console.log(`• Created demo user ${DEMO_ACCOUNT.email}`);

  await Item.init();
  await Tag.init();
  await Chunk.init();

  const tagIds = new Map<string, mongoose.Types.ObjectId>();
  for (const tag of TAGS) {
    const doc = await Tag.create({ userId, ...tag });
    tagIds.set(tag.name, doc._id);
  }
  console.log(`• Created ${TAGS.length} tags`);

  const delay = env.aiEnabled ? 4500 : 0;
  console.log(`• Saving and processing ${ITEMS.length} saves (AI ${env.aiEnabled ? "on" : "off"})…`);
  let index = 0;
  for (const seed of ITEMS) {
    index++;
    const createdAt = new Date(Date.now() - seed.daysAgo * 86_400_000 - index * 60_000);
    const tags = (seed.tags ?? []).map((name) => tagIds.get(name)!).filter(Boolean);
    const doc =
      seed.type === "note"
        ? await Item.create({
            userId,
            type: "note",
            title: seed.title ?? null,
            titleSource: seed.title ? "user" : null,
            content: seed.content,
            excerpt: makeExcerpt(seed.content),
            tags,
            pinned: Boolean(seed.pinned),
            status: "pending",
          })
        : await Item.create({
            userId,
            type: "link",
            sourceUrl: seed.url,
            siteName: siteNameFromUrl(seed.url),
            mediaType: guessMediaType(seed.url),
            tags,
            pinned: Boolean(seed.pinned),
            status: "pending",
          });
    await Item.updateOne({ _id: doc._id }, { $set: { createdAt, updatedAt: createdAt } }, { timestamps: false });

    const started = Date.now();
    await processItem(String(doc._id));
    const after = await Item.findById(doc._id).lean();
    const label = seed.type === "note" ? (after?.title ?? "note") : seed.url;
    console.log(
      `  ${String(index).padStart(2)}. [${after?.status}] ${label}${after?.processingError ? ` (${after.processingError})` : ""} · ${Date.now() - started}ms`,
    );
    if (delay && index < ITEMS.length) await sleep(delay);
  }

  const chunkCount = await Chunk.countDocuments({ userId });
  console.log(`• Indexed ${chunkCount} chunks`);
  console.log("\nDemo account ready:");
  console.log(`  email:    ${DEMO_ACCOUNT.email}`);
  console.log(`  password: ${DEMO_ACCOUNT.password}\n`);
}

main()
  .catch((error) => {
    console.error("Seed failed:", error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await mongoose.disconnect();
    await getMongoClient().close();
  });
