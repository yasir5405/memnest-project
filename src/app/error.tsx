"use client";

import Link from "next/link";
import { useEffect } from "react";

import { Button } from "@/components/ui/button";

export default function GlobalError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <div className="flex min-h-[60dvh] flex-col items-center justify-center gap-5 px-6 text-center">
      <h1 className="font-serif text-5xl">Something slipped.</h1>
      <p className="max-w-sm text-muted-foreground">We hit an unexpected snag. Your saves are safe. Try again in a moment.</p>
      <div className="flex gap-2">
        <Button className="rounded-full px-6" onClick={reset}>
          Try again
        </Button>
        <Button variant="outline" className="rounded-full px-6" asChild>
          <Link href="/app">Go home</Link>
        </Button>
      </div>
    </div>
  );
}
