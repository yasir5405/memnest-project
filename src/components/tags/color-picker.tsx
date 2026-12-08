"use client";

import { Check } from "lucide-react";

import { TAG_COLORS, TAG_COLOR_HEX, type TagColor } from "@/lib/constants";
import { cn } from "@/lib/utils";

export function ColorPicker({
  value,
  onChange,
  disabled,
  label = "Tag color",
}: {
  value: TagColor;
  onChange: (color: TagColor) => void;
  disabled?: boolean;
  label?: string;
}) {
  return (
    <div role="radiogroup" aria-label={label} className="flex flex-wrap gap-1.5">
      {TAG_COLORS.map((color) => {
        const selected = color === value;
        return (
          <button
            key={color}
            type="button"
            role="radio"
            aria-checked={selected}
            aria-label={color}
            title={color}
            disabled={disabled}
            onClick={() => onChange(color)}
            className={cn(
              "flex size-7 items-center justify-center rounded-full outline-none ring-offset-2 ring-offset-background transition focus-visible:ring-3 focus-visible:ring-ring/60 disabled:opacity-50",
              selected && "ring-2 ring-foreground/70",
            )}
            style={{ backgroundColor: TAG_COLOR_HEX[color] }}
          >
            {selected && <Check className="size-3.5 text-white" aria-hidden />}
          </button>
        );
      })}
    </div>
  );
}
