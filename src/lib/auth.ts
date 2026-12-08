import "server-only";

import { betterAuth, type BetterAuthPlugin } from "better-auth";
import { mongodbAdapter } from "better-auth/adapters/mongodb";
import { nextCookies } from "better-auth/next-js";

import { getMongoClient } from "@/lib/db";
import { env } from "@/lib/env";

/**
 * Builds a better-auth instance. The app uses `auth` below (with the Next.js
 * cookies plugin); scripts such as the seed build one without it.
 */
export function createAuth(plugins: BetterAuthPlugin[] = []) {
  return betterAuth({
    appName: "Memnest",
    baseURL: env.appUrl,
    secret: env.BETTER_AUTH_SECRET,
    // Transactions are left off so the app also works on a standalone (non replica set) MongoDB.
    database: mongodbAdapter(getMongoClient().db()),
    trustedOrigins: [env.appUrl, ...(env.VERCEL_URL ? [`https://${env.VERCEL_URL}`] : [])],
    emailAndPassword: {
      enabled: true,
      minPasswordLength: 8,
      maxPasswordLength: 128,
      autoSignIn: true,
    },
    socialProviders: env.googleEnabled
      ? {
          google: {
            clientId: env.GOOGLE_CLIENT_ID as string,
            clientSecret: env.GOOGLE_CLIENT_SECRET as string,
            prompt: "select_account",
          },
        }
      : {},
    session: {
      expiresIn: 60 * 60 * 24 * 30,
      updateAge: 60 * 60 * 24,
    },
    plugins,
  });
}

// nextCookies must be the last plugin so cookies set by auth.api calls reach the response.
export const auth = createAuth([nextCookies()]);

export type Session = typeof auth.$Infer.Session;
export type SessionUser = Session["user"];
