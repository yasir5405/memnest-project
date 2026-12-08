import Link from "next/link";
import { Fragment } from "react";

import type { AskSource } from "@/lib/types";

function withCitations(text: string, sources: AskSource[], keyPrefix: string) {
  const byNumber = new Map(sources.map((s) => [s.n, s]));
  return text.split(/(\[\d+\])/g).map((part, i) => {
    const match = part.match(/^\[(\d+)\]$/);
    const source = match ? byNumber.get(Number(match[1])) : undefined;
    if (!source) return <Fragment key={`${keyPrefix}-${i}`}>{part}</Fragment>;
    return (
      <sup key={`${keyPrefix}-${i}`} className="mx-0.5">
        <Link
          href={`/app/items/${source.itemId}`}
          title={source.title}
          aria-label={`Source ${source.n}: ${source.title}`}
          className="inline-flex h-4 min-w-4 items-center justify-center rounded-full bg-secondary px-1 text-[10px] font-semibold text-secondary-foreground no-underline outline-none transition-colors hover:bg-primary hover:text-primary-foreground focus-visible:ring-2 focus-visible:ring-ring"
        >
          {source.n}
        </Link>
      </sup>
    );
  });
}

/** Renders a plain-text answer with "- " bullets and [n] citation chips. */
export function AnswerText({ text, sources }: { text: string; sources: AskSource[] }) {
  const blocks: { type: "p" | "ul"; lines: string[] }[] = [];
  for (const raw of text.split("\n")) {
    const line = raw.trimEnd();
    if (!line.trim()) {
      blocks.push({ type: "p", lines: [] });
      continue;
    }
    const bullet = line.match(/^\s*[-*•]\s+(.*)$/);
    const last = blocks[blocks.length - 1];
    if (bullet) {
      if (last?.type === "ul") last.lines.push(bullet[1]!);
      else blocks.push({ type: "ul", lines: [bullet[1]!] });
    } else if (last?.type === "p" && last.lines.length) {
      last.lines.push(line);
    } else {
      blocks.push({ type: "p", lines: [line.replace(/\*\*/g, "")] });
    }
  }

  return (
    <div className="flex flex-col gap-3 text-[16px] leading-relaxed text-foreground">
      {blocks
        .filter((b) => b.lines.length)
        .map((block, i) =>
          block.type === "ul" ? (
            <ul key={i} className="ml-5 flex list-disc flex-col gap-1.5 marker:text-muted-foreground">
              {block.lines.map((line, j) => (
                <li key={j}>{withCitations(line.replace(/\*\*/g, ""), sources, `${i}-${j}`)}</li>
              ))}
            </ul>
          ) : (
            <p key={i}>{withCitations(block.lines.join(" "), sources, String(i))}</p>
          ),
        )}
    </div>
  );
}
