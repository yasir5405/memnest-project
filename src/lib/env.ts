import "server-only";

import { z } from "zod";

/**
 * Typed, validated environment. Import `env` from here instead of reading
 * `process.env` directly anywhere on the server.
 */

const flag = z
  .enum(["true", "false", "1", "0"])
  .optional()
  .transform((v) => v === "true" || v === "1");

const optional = z.string().trim().min(1).optional();

const schema = z.object({
  NODE_ENV: z.enum(["development", "production", "test"]).default("development"),

  MONGODB_URI: z
    .string({ error: "MONGODB_URI is required, e.g. mongodb+srv://user:pass@cluster.mongodb.net/memnest" })
    .regex(/^mongodb(\+srv)?:\/\//, "MONGODB_URI must start with mongodb:// or mongodb+srv://"),

  BETTER_AUTH_SECRET: z
    .string({ error: "BETTER_AUTH_SECRET is required. Generate one with: openssl rand -base64 32" })
    .min(32, "BETTER_AUTH_SECRET must be at least 32 characters long."),
  BETTER_AUTH_URL: z.url("BETTER_AUTH_URL must be a full URL, e.g. https://memnest.vercel.app").optional(),
  NEXT_PUBLIC_APP_URL: z.url("NEXT_PUBLIC_APP_URL must be a full URL").optional(),

  GOOGLE_CLIENT_ID: optional,
  GOOGLE_CLIENT_SECRET: optional,

  GEMINI_API_KEY: optional,
  GEMINI_EMBEDDING_MODEL: z.string().trim().min(1).default("gemini-embedding-001"),
  GEMINI_CHAT_MODEL: z.string().trim().min(1).default("gemini-3.5-flash-lite"),
  EMBEDDING_DIMENSIONS: z.coerce
    .number()
    .int()
    .min(128, "EMBEDDING_DIMENSIONS must be between 128 and 3072")
    .max(3072, "EMBEDDING_DIMENSIONS must be between 128 and 3072")
    .default(768),

  ATLAS_VECTOR_SEARCH: flag,
  ATLAS_VECTOR_INDEX: z.string().trim().min(1).default("chunk_vector_index"),

  // Set automatically on Vercel.
  VERCEL_URL: optional,
  VERCEL_PROJECT_PRODUCTION_URL: optional,
});

function parseEnv() {
  // Treat empty strings (e.g. `GEMINI_API_KEY=`) as "not set".
  const raw = Object.fromEntries(
    Object.entries(process.env).map(([k, v]) => [k, v === "" ? undefined : v]),
  );
  const parsed = schema.safeParse(raw);
  if (!parsed.success) {
    const lines = parsed.error.issues.map((i) => `  - ${i.path.join(".")}: ${i.message}`);
    throw new Error(
      `Memnest is missing or has invalid environment variables:\n${lines.join("\n")}\n` +
        `Copy .env.example to .env.local and fill in the values.`,
    );
  }
  return parsed.data;
}

const data = parseEnv();

function resolveAppUrl(): string {
  if (data.BETTER_AUTH_URL) return data.BETTER_AUTH_URL.replace(/\/$/, "");
  if (data.NEXT_PUBLIC_APP_URL) return data.NEXT_PUBLIC_APP_URL.replace(/\/$/, "");
  if (data.VERCEL_PROJECT_PRODUCTION_URL) return `https://${data.VERCEL_PROJECT_PRODUCTION_URL}`;
  if (data.VERCEL_URL) return `https://${data.VERCEL_URL}`;
  return "http://localhost:3000";
}

export const env = {
  ...data,
  appUrl: resolveAppUrl(),
  aiEnabled: Boolean(data.GEMINI_API_KEY),
  googleEnabled: Boolean(data.GOOGLE_CLIENT_ID && data.GOOGLE_CLIENT_SECRET),
  vectorBackend: (data.ATLAS_VECTOR_SEARCH ? "atlas" : "local") as "atlas" | "local",
  isProduction: data.NODE_ENV === "production",
};
