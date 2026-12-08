import Link from "next/link";

import { Logo } from "@/components/brand";
import { Button } from "@/components/ui/button";

export default function NotFound() {
  return (
    <div className="flex min-h-dvh flex-col items-center justify-center gap-6 px-6 text-center">
      <Logo />
      <h1 className="font-serif text-5xl">Nothing nests here.</h1>
      <p className="max-w-sm text-muted-foreground">That page doesn&apos;t exist, or it moved somewhere else.</p>
      <Button asChild className="rounded-full px-6">
        <Link href="/app">Back to your nest</Link>
      </Button>
    </div>
  );
}
