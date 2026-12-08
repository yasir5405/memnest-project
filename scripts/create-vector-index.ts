/**
 * Creates (or reports) the Atlas Vector Search index on the `chunks` collection.
 *
 *   pnpm atlas:index
 *
 * Requires a MongoDB Atlas cluster. Afterwards set ATLAS_VECTOR_SEARCH=true.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";

import { MongoClient } from "mongodb";

const uri = process.env.MONGODB_URI;
const name = process.env.ATLAS_VECTOR_INDEX || "chunk_vector_index";
const dimensions = Number(process.env.EMBEDDING_DIMENSIONS || 768);

async function main() {
  if (!uri) throw new Error("MONGODB_URI is not set");
  const definition = JSON.parse(readFileSync(join(process.cwd(), "scripts", "atlas-vector-index.json"), "utf8")) as {
    fields: { type: string; path: string; numDimensions?: number }[];
  };
  for (const field of definition.fields) if (field.type === "vector") field.numDimensions = dimensions;

  const client = new MongoClient(uri);
  try {
    const db = client.db();
    if (!(await db.listCollections({ name: "chunks" }).hasNext())) await db.createCollection("chunks");
    const chunks = db.collection("chunks");
    const existing = await chunks.listSearchIndexes(name).toArray();
    if (existing.length) {
      console.log(`Index "${name}" already exists (status: ${(existing[0] as { status?: string } | undefined)?.status ?? "unknown"}).`);
      return;
    }
    await chunks.createSearchIndex({ name, type: "vectorSearch", definition });
    console.log(`Created vector index "${name}" on ${db.databaseName}.chunks. It takes a minute to build.`);
    console.log("Then set ATLAS_VECTOR_SEARCH=true.");
  } finally {
    await client.close();
  }
}

main().catch((error: unknown) => {
  console.error("Could not create the index:", error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
