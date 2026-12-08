import "server-only";

import mongoose from "mongoose";
import { MongoClient } from "mongodb";

import { env } from "@/lib/env";

type MongoCache = {
  conn: typeof mongoose | null;
  promise: Promise<typeof mongoose> | null;
  client: MongoClient | null;
};

// Stored on globalThis so Next.js hot reloads and warm serverless invocations
// reuse the same connection pool instead of opening new ones.
const globalForMongo = globalThis as typeof globalThis & { __memnestMongo?: MongoCache };
const cache: MongoCache = (globalForMongo.__memnestMongo ??= { conn: null, promise: null, client: null });

/** Connects Mongoose (app data). Safe to call on every request. */
export async function connectDB(): Promise<typeof mongoose> {
  if (cache.conn) return cache.conn;
  if (!cache.promise) {
    cache.promise = mongoose
      .connect(env.MONGODB_URI, { bufferCommands: false, maxPoolSize: 10 })
      .catch((error: unknown) => {
        cache.promise = null;
        throw error;
      });
  }
  cache.conn = await cache.promise;
  return cache.conn;
}

/**
 * Cached native MongoClient on the same URI, used by better-auth's adapter
 * (which needs a `Db` synchronously at startup). The driver connects lazily
 * on the first operation.
 */
export function getMongoClient(): MongoClient {
  if (!cache.client) {
    cache.client = new MongoClient(env.MONGODB_URI, { maxPoolSize: 10 });
  }
  return cache.client;
}
