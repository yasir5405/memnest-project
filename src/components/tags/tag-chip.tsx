import { X } from "lucide-react";

import { TAG_COLOR_HEX, type TagColor } from "@/lib/constants";
import { cn } from "@/lib/utils";

export function TagDot({ color, className }: { color: TagColor; className?: string }) {
  return (
    <span
      aria-hidden
      className={cn("inline-block size-2 shrink-0 rounded-full", className)}
      style={{ backgroundColor: TAG_COLOR_HEX[color] }}
    />
  );
}

export function tagTint(color: TagColor, strength = 14): React.CSSProperties {
  const hex = TAG_COLOR_HEX[color];
  return {
    backgroundColor: `color-mix(in oklab, ${hex} ${strength}%, transparent)`,
    borderColor: `color-mix(in oklab, ${hex} ${strength * 2}%, transparent)`,
  };
}

export function TagChip({
  name,
  color,
  onRemove,
  className,
}: {
  name: string;
  color: TagColor;
  onRemove?: () => void;
  className?: string;
}) {
  return (
    <span
      className={cn("inline-flex h-6 max-w-full items-center gap-1.5 rounded-full border px-2.5 text-xs text-foreground", onRemove && "pr-1", className)}
      style={tagTint(color)}
    >
      <TagDot color={color} className="size-1.5" />
      <span className="truncate">{name}</span>
      {onRemove && (
        <button
          type="button"
          onClick={onRemove}
          className="ml-0.5 inline-flex size-4 items-center justify-center rounded-full text-muted-foreground outline-none hover:bg-foreground/10 hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/50"
          aria-label={`Remove tag ${name}`}
        >
          <X className="size-3" />
        </button>
      )}
    </span>
  );
}
