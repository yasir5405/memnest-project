import type { Metadata } from "next";

import { SignUpForm } from "@/components/auth/sign-up-form";
import { env } from "@/lib/env";

export const metadata: Metadata = { title: "Make a nest" };

export default function SignUpPage() {
  return (
    <div className="flex flex-col gap-8">
      <div className="flex flex-col gap-3">
        <h1 className="font-serif text-5xl leading-[1.05] tracking-tight">
          Make room for <em className="text-primary">everything</em> you&apos;ll want back.
        </h1>
        <p className="text-[15px] leading-relaxed text-muted-foreground">
          Notes, links, half-thoughts. Find them later by meaning, not by remembering the words.
        </p>
      </div>
      <SignUpForm googleEnabled={env.googleEnabled} />
    </div>
  );
}
