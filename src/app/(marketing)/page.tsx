import { ArrowRight } from "lucide-react";
import Link from "next/link";
import { redirect } from "next/navigation";

import { Logo } from "@/components/brand";
import { Button } from "@/components/ui/button";
import { getSession } from "@/lib/session";

const STEPS = [
  {
    n: "01",
    title: "Save",
    body: "Type a thought or paste a link. Notes, articles, videos, posts: one box for all of it.",
  },
  {
    n: "02",
    title: "We file it",
    body: "We read the page, write a title, suggest tags and index it by meaning. No folders to pick.",
  },
  {
    n: "03",
    title: "Ask",
    body: "Search the way you remember, or ask a question and get an answer from your own saves, with sources.",
  },
];

export default async function LandingPage() {
  const session = await getSession();
  if (session) redirect("/app");

  return (
    <div className="flex min-h-dvh flex-col">
      <header className="mx-auto flex w-full max-w-5xl items-center justify-between px-6 py-6 sm:px-10">
        <Logo />
        <nav className="flex items-center gap-1">
          <Button variant="ghost" className="rounded-full" asChild>
            <Link href="/sign-in">Log in</Link>
          </Button>
        </nav>
      </header>

      <main className="mx-auto flex w-full max-w-5xl flex-1 flex-col px-6 sm:px-10">
        <section className="flex flex-col gap-8 pt-16 pb-20 sm:pt-28">
          <h1 className="max-w-3xl font-serif text-6xl leading-[0.98] tracking-tight sm:text-8xl">
            Your second brain, <em className="text-primary">without</em> the filing.
          </h1>
          <p className="max-w-xl text-lg leading-relaxed text-muted-foreground">
            Memnest keeps the notes, links and half-thoughts you&apos;d otherwise lose, then finds them by what they mean,
            not by the exact words you used.
          </p>
          <div className="flex flex-wrap items-center gap-3">
            <Button asChild className="h-12 rounded-full px-7 text-base">
              <Link href="/sign-up">
                Make a nest <ArrowRight />
              </Link>
            </Button>
            <Button asChild variant="outline" className="h-12 rounded-full px-7 text-base">
              <Link href="/sign-in">Log in</Link>
            </Button>
          </div>
        </section>

        <section aria-label="How it works" className="grid gap-px overflow-hidden rounded-3xl border border-border/70 bg-border/70 sm:grid-cols-3">
          {STEPS.map((step, i) => (
            <div key={step.n} className="flex flex-col gap-3 bg-card p-6 sm:p-8">
              <span className="text-xs font-medium tracking-widest text-muted-foreground">{step.n}</span>
              <h2 className="flex items-center gap-2 font-serif text-3xl">
                {step.title}
                {i < STEPS.length - 1 && <ArrowRight className="hidden size-4 text-muted-foreground sm:inline" aria-hidden />}
              </h2>
              <p className="text-[15px] leading-relaxed text-muted-foreground">{step.body}</p>
            </div>
          ))}
        </section>

        <section className="py-20">
          <figure className="max-w-2xl">
            <blockquote className="font-serif text-3xl leading-snug sm:text-4xl">
              “Something I wrote about that game with the huge open world…”
            </blockquote>
            <figcaption className="mt-4 text-sm text-muted-foreground">
              Found, even though the note never says the game&apos;s name.
            </figcaption>
          </figure>
        </section>
      </main>

      <footer className="mx-auto w-full max-w-5xl px-6 py-8 text-sm text-muted-foreground sm:px-10">
        Memnest · a quiet place for everything you&apos;ll want back.
      </footer>
    </div>
  );
}
