"use client";

import { useEffect, useRef, useState } from "react";
import { useSiteImages } from "@/components/site-image-provider";

function getInitials(name?: string) {
  const cleaned = String(name ?? "")
    .replace(/^(?:mr|mrs|ms|dr|rev|fr|sr)\.?\s+/i, "")
    .trim();
  const parts = cleaned.split(/\s+/).filter(Boolean);
  const letters = parts
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? "")
    .join("");
  return letters || "SL";
}

export function LeadershipAvatar({
  slot,
  name,
  className = "h-20 w-20",
}: {
  slot: "chairman" | "principal";
  name: string;
  className?: string;
}) {
  const images = useSiteImages();
  const src = images[slot];
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  const imgRef = useRef<HTMLImageElement | null>(null);
  const failed = Boolean(src) && failedSrc === src;

  useEffect(() => {
    const img = imgRef.current;
    if (src && img && img.complete && img.naturalWidth === 0) {
      queueMicrotask(() => setFailedSrc(src));
    }
  }, [src]);

  return (
    <div
      className={`relative shrink-0 overflow-hidden rounded-2xl border-2 border-gold-400 bg-navy-900 shadow-md ${className}`}
    >
      {!src || failed ? (
        <div className="flex h-full w-full items-center justify-center bg-gradient-to-br from-navy-800 to-navy-900 text-xl font-extrabold tracking-wide text-gold-300">
          {getInitials(name)}
        </div>
      ) : (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          ref={imgRef}
          src={src}
          alt={name}
          data-site-image-slot={slot}
          loading="lazy"
          decoding="async"
          onError={() => setFailedSrc(src)}
          className="h-full w-full object-cover object-top"
        />
      )}
    </div>
  );
}
