"use client";

import {
  createContext,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import {
  DEFAULT_SITE_IMAGES,
  type SiteImageKey,
} from "@/lib/site-images";

const SiteImagesContext =
  createContext<Record<SiteImageKey, string>>(DEFAULT_SITE_IMAGES);

export function SiteImageProvider({
  initialImages,
  children,
}: {
  initialImages?: Record<SiteImageKey, string>;
  children: ReactNode;
}) {
  const [images, setImages] = useState<Record<SiteImageKey, string>>(
    () => initialImages ?? DEFAULT_SITE_IMAGES,
  );

  useEffect(() => {
    const controller = new AbortController();

    async function loadImages() {
      try {
        const response = await fetch("/api/site-images", {
          cache: "no-store",
          signal: controller.signal,
        });
        if (!response.ok) throw new Error("Unable to load website images.");

        const result = (await response.json()) as {
          success?: boolean;
          images?: Partial<Record<SiteImageKey, string>>;
        };
        if (!result.success || !result.images) {
          throw new Error("Website images response is invalid.");
        }
        setImages({ ...DEFAULT_SITE_IMAGES, ...result.images });
      } catch (error) {
        if (error instanceof Error && error.name === "AbortError") return;
      }
    }

    function handleSingleUpdate(event: Event) {
      const custom = event as CustomEvent<{
        slot?: SiteImageKey;
        imageUrl?: string;
      }>;
      if (custom.detail?.slot && custom.detail?.imageUrl) {
        const { slot, imageUrl } = custom.detail;
        setImages((prev) => ({ ...prev, [slot]: imageUrl }));
      }
    }

    if (!initialImages) {
      void loadImages();
    }
    window.addEventListener("wd-site-image-update", handleSingleUpdate);
    return () => {
      controller.abort();
      window.removeEventListener("wd-site-image-update", handleSingleUpdate);
    };
  }, [initialImages]);

  return (
    <SiteImagesContext.Provider value={images}>
      {children}
    </SiteImagesContext.Provider>
  );
}

export function useSiteImages() {
  return useContext(SiteImagesContext);
}

export function SiteImage({
  slot,
  src,
  alt,
  className,
  fill = false,
  priority = false,
  onError,
}: {
  slot: SiteImageKey;
  src?: string;
  alt: string;
  className?: string;
  fill?: boolean;
  priority?: boolean;
  onError?: () => void;
}) {
  const images = useContext(SiteImagesContext);
  const imgRef = useRef<HTMLImageElement | null>(null);
  const resolvedSrc = images[slot] || src || DEFAULT_SITE_IMAGES[slot];
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  const imageClass = fill
    ? `absolute inset-0 h-full w-full ${className ?? ""}`
    : className;

  useEffect(() => {
    const img = imgRef.current;
    if (img && img.complete && img.naturalWidth === 0) {
      queueMicrotask(() => {
        setFailedSrc(resolvedSrc);
        onError?.();
      });
    }
  }, [resolvedSrc, onError]);

  if (failedSrc === resolvedSrc) {
    return null;
  }

  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      ref={imgRef}
      src={resolvedSrc}
      alt={alt}
      data-site-image-slot={slot}
      className={imageClass}
      loading={priority ? "eager" : "lazy"}
      fetchPriority={priority ? "high" : "auto"}
      decoding="async"
      onError={() => {
        setFailedSrc(resolvedSrc);
        onError?.();
      }}
    />
  );
}
