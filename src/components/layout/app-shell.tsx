"use client";

import { Command as CommandIcon, Home, Menu, Search, Settings, Tags } from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";

import { Logo } from "@/components/brand";
import { CommandPalette } from "@/components/layout/command-palette";
import { UserProvider, type ShellUser } from "@/components/layout/user-context";
import { UserMenu } from "@/components/layout/user-menu";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { cn } from "@/lib/utils";

const NAV = [
  { href: "/app", label: "Home", icon: Home },
  { href: "/app/search", label: "Search & Ask", icon: Search },
  { href: "/app/tags", label: "Tags", icon: Tags },
  { href: "/app/settings", label: "Settings", icon: Settings },
] as const;

function isActive(pathname: string, href: string) {
  return href === "/app" ? pathname === "/app" || pathname.startsWith("/app/items") : pathname.startsWith(href);
}

function NavLinks({ onNavigate }: { onNavigate?: () => void }) {
  const pathname = usePathname();
  return (
    <nav aria-label="Main" className="flex flex-col gap-0.5">
      {NAV.map(({ href, label, icon: Icon }) => {
        const active = isActive(pathname, href);
        return (
          <Link
            key={href}
            href={href}
            onClick={onNavigate}
            aria-current={active ? "page" : undefined}
            className={cn(
              "flex items-center gap-3 rounded-xl px-3 py-2 text-sm text-muted-foreground outline-none transition-colors hover:bg-muted hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50",
              active && "bg-muted font-medium text-foreground",
            )}
          >
            <Icon className="size-4" aria-hidden />
            {label}
          </Link>
        );
      })}
    </nav>
  );
}

function isTypingTarget(target: EventTarget | null) {
  if (!(target instanceof HTMLElement)) return false;
  return target.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName);
}

export function AppShell({ user, children }: { user: ShellUser; children: React.ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);

  // Global shortcuts: Cmd/Ctrl+K opens the palette, "/" jumps to search.
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        setPaletteOpen((open) => !open);
        return;
      }
      if (event.key === "/" && !event.metaKey && !event.ctrlKey && !event.altKey && !isTypingTarget(event.target)) {
        event.preventDefault();
        const input = document.getElementById("search-input");
        if (input) input.focus();
        else router.push("/app/search");
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [router]);

  return (
    <UserProvider user={user}>
      <div className="min-h-dvh md:grid md:grid-cols-[15rem_1fr]">
        {/* Desktop sidebar */}
        <aside className="sticky top-0 hidden h-dvh flex-col border-r border-border/70 px-4 py-6 md:flex">
          <div className="px-3">
            <Logo href="/app" />
          </div>
          <button
            type="button"
            onClick={() => setPaletteOpen(true)}
            className="mt-8 flex items-center gap-2 rounded-xl border border-border/80 px-3 py-2 text-left text-sm text-muted-foreground outline-none transition-colors hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50"
          >
            <Search className="size-4" aria-hidden />
            <span className="flex-1">Jump to…</span>
            <kbd className="inline-flex items-center gap-0.5 rounded-md border border-border bg-background px-1.5 text-[10px] font-medium">
              <CommandIcon className="size-2.5" aria-hidden />K
            </kbd>
          </button>
          <div className="mt-6">
            <NavLinks />
          </div>
          <div className="mt-auto">
            <UserMenu showName />
          </div>
        </aside>

        <div className="flex min-w-0 flex-col">
          {/* Mobile top bar */}
          <header className="sticky top-0 z-30 flex h-14 items-center gap-1 border-b border-border/70 bg-background/90 px-3 backdrop-blur md:hidden">
            <Sheet open={menuOpen} onOpenChange={setMenuOpen}>
              <SheetTrigger asChild>
                <Button variant="ghost" size="icon" aria-label="Open menu">
                  <Menu className="size-5" />
                </Button>
              </SheetTrigger>
              <SheetContent side="bottom" className="rounded-t-3xl px-4 pb-8">
                <SheetHeader className="px-1">
                  <SheetTitle className="font-serif text-2xl font-normal">memnest</SheetTitle>
                  <SheetDescription className="sr-only">Navigation</SheetDescription>
                </SheetHeader>
                <NavLinks onNavigate={() => setMenuOpen(false)} />
              </SheetContent>
            </Sheet>
            <Logo href="/app" className="text-xl" />
            <div className="ml-auto flex items-center gap-1">
              {!pathname.startsWith("/app/search") && (
                <Button variant="ghost" size="icon" aria-label="Search" asChild>
                  <Link href="/app/search">
                    <Search className="size-5" />
                  </Link>
                </Button>
              )}
              <UserMenu side="bottom" />
            </div>
          </header>

          <main className="flex-1 px-4 pt-6 pb-24 sm:px-6 md:pt-12">{children}</main>
        </div>
      </div>
      <CommandPalette open={paletteOpen} onOpenChange={setPaletteOpen} />
    </UserProvider>
  );
}
