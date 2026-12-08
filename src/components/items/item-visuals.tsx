"use client";

import { Globe, Image as ImageIcon, Play } from "lucide-react";
import { useState } from "react";

import { cn } from "@/lib/utils";

export function XLogo({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden className={cn("size-4 fill-current", className)}>
      <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z" />
    </svg>
  );
}

/** Site favicon that quietly falls back to a globe. */
export function Favicon({ src, className }: { src: string | null; className?: string }) {
  const [failed, setFailed] = useState(false);
  if (!src || failed) return <Globe className={cn("size-3.5 shrink-0 text-muted-foreground", className)} aria-hidden />;
  return (
    // eslint-disable-next-line @next/next/no-img-element -- favicons come from arbitrary hosts
    <img
      src={src}
      alt=""
      width={14}
      height={14}
      loading="lazy"
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={cn("size-3.5 shrink-0 rounded-sm object-contain", className)}
    />
  );
}

/** 16:9 thumbnail with a tasteful placeholder and an optional play overlay. */
export function Thumbnail({
  src,
  siteName,
  faviconUrl,
  video = false,
  className,
  large = false,
}: {
  src: string | null;
  siteName: string | null;
  faviconUrl: string | null;
  video?: boolean;
  className?: string;
  large?: boolean;
}) {
  const [failed, setFailed] = useState(false);
  const show = src && !failed;
  return (
    <div className={cn("relative aspect-video w-full overflow-hidden rounded-xl bg-muted", className)}>
      {show ? (
        // eslint-disable-next-line @next/next/no-img-element -- thumbnails come from arbitrary hosts
        <img
          src={src}
          alt=""
          loading="lazy"
          decoding="async"
          referrerPolicy="no-referrer"
          onError={() => setFailed(true)}
          className="absolute inset-0 size-full object-cover"
        />
      ) : (
        <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 text-muted-foreground">
          {siteName || faviconUrl ? (
            <>
              <Favicon src={faviconUrl} className={large ? "size-6" : "size-5"} />
              <span className={cn("font-serif", large ? "text-2xl" : "text-lg")}>{siteName}</span>
            </>
          ) : (
            <ImageIcon className="size-6" aria-hidden />
          )}
        </div>
      )}
      {video && (
        <div className="absolute inset-0 flex items-center justify-center">
          <span className={cn("flex items-center justify-center rounded-full bg-black/55 text-white backdrop-blur-sm", large ? "size-16" : "size-12")}>
            <Play className={cn("translate-x-px fill-current", large ? "size-7" : "size-5")} aria-hidden />
          </span>
        </div>
      )}
    </div>
  );
}
