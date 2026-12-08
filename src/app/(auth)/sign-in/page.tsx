import type { Metadata } from "next";

import { SignInForm } from "@/components/auth/sign-in-form";
import { env } from "@/lib/env";

export const metadata: Metadata = { title: "Log in" };

export default async function SignInPage({ searchParams }: { searchParams: Promise<{ next?: string; expired?: string }> }) {
  const { next, expired } = await searchParams;
  return (
    <div className="flex flex-col gap-8">
      <div className="flex flex-col gap-3">
        <h1 className="font-serif text-5xl leading-[1.05] tracking-tight">Welcome back.</h1>
        <p className="text-[15px] leading-relaxed text-muted-foreground">Everything you saved is still where you left it.</p>
      </div>
      <SignInForm
        googleEnabled={env.googleEnabled}
        showDemo={process.env.NODE_ENV !== "production"}
        next={next}
        expired={expired === "1"}
      />
    </div>
  );
}
