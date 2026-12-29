"use client";

export type CompressImageOptions = {
  maxDimension?: number;
  maxBytes?: number;
  initialQuality?: number;
};

function canvasToBlob(
  canvas: HTMLCanvasElement,
  mimeType: string,
  quality: number,
): Promise<Blob | null> {
  return new Promise((resolve) => {
    try {
      canvas.toBlob((blob) => resolve(blob), mimeType, quality);
    } catch {
      resolve(null);
    }
  });
}

async function decodeImageSource(file: File): Promise<{
  width: number;
  height: number;
  draw: (ctx: CanvasRenderingContext2D, w: number, h: number) => void;
  cleanup: () => void;
}> {
  if (typeof createImageBitmap === "function") {
    try {
      const bitmap = await createImageBitmap(file);
      return {
        width: bitmap.width,
        height: bitmap.height,
        draw: (ctx, w, h) => ctx.drawImage(bitmap, 0, 0, w, h),
        cleanup: () => {
          try {
            bitmap.close();
          } catch {
            // ignore
          }
        },
      };
    } catch {
      // Fall through to HTMLImageElement for Safari / legacy decoders
    }
  }

  const objectUrl = URL.createObjectURL(file);
  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const el = new Image();
    el.onload = () => resolve(el);
    el.onerror = () => reject(new Error("Unable to decode image."));
    el.src = objectUrl;
  });

  return {
    width: img.naturalWidth || img.width,
    height: img.naturalHeight || img.height,
    draw: (ctx, w, h) => ctx.drawImage(img, 0, 0, w, h),
    cleanup: () => URL.revokeObjectURL(objectUrl),
  };
}

/**
 * Compresses any browser-decodable image (of any initial file size) on the client
 * into an optimized WebP (or JPEG fallback for older Safari) prior to upload,
 * while preserving animated GIFs unless oversized.
 */
export async function compressImageForUpload(
  file: File,
  options: CompressImageOptions = {},
): Promise<File> {
  const maxDimension = options.maxDimension ?? 1920;
  const maxBytes = options.maxBytes ?? 2.5 * 1024 * 1024;
  const initialQuality = options.initialQuality ?? 0.84;

  if (typeof window === "undefined" || !file || file.size <= 0) {
    return file;
  }

  // Keep small animated GIFs intact so animation isn't lost
  if (file.type === "image/gif" && file.size <= 4 * 1024 * 1024) {
    return file;
  }

  // Only compress image files
  if (
    file.type &&
    !file.type.startsWith("image/") &&
    !/\.(jpe?g|png|webp|gif|bmp|avif|heic|heif|tiff?)$/i.test(file.name)
  ) {
    return file;
  }

  let decoded: Awaited<ReturnType<typeof decodeImageSource>> | null = null;
  try {
    decoded = await decodeImageSource(file);
    if (!decoded.width || !decoded.height) return file;

    let targetWidth = decoded.width;
    let targetHeight = decoded.height;
    const longest = Math.max(targetWidth, targetHeight);
    if (longest > maxDimension) {
      const ratio = maxDimension / longest;
      targetWidth = Math.max(1, Math.round(targetWidth * ratio));
      targetHeight = Math.max(1, Math.round(targetHeight * ratio));
    }

    const canvas = document.createElement("canvas");
    const ctx = canvas.getContext("2d");
    if (!ctx) return file;

    let bestBlob: Blob | null = null;
    let outputMime = "image/webp";

    // Try progressive quality + dimension reduction until under maxBytes
    for (let scale = 1; scale >= 0.4; scale *= 0.75) {
      canvas.width = Math.max(1, Math.round(targetWidth * scale));
      canvas.height = Math.max(1, Math.round(targetHeight * scale));
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      decoded.draw(ctx, canvas.width, canvas.height);

      for (const quality of [initialQuality, 0.72, 0.6, 0.48]) {
        let blob = await canvasToBlob(canvas, "image/webp", quality);
        // Safari < 16 returns image/png when webp encoding is unsupported
        if (!blob || (blob.type && blob.type !== "image/webp")) {
          outputMime = "image/jpeg";
          blob = await canvasToBlob(canvas, "image/jpeg", quality);
        } else {
          outputMime = "image/webp";
        }

        if (blob && blob.size > 0) {
          if (!bestBlob || blob.size < bestBlob.size) {
            bestBlob = blob;
          }
          if (blob.size <= maxBytes) {
            const baseName = file.name.replace(/\.[^.]+$/, "") || "photo";
            const ext = outputMime === "image/webp" ? "webp" : "jpg";
            if (file.size <= 350 * 1024 && blob.size >= file.size) {
              return file;
            }
            return new File([blob], `${baseName}.${ext}`, {
              type: outputMime,
              lastModified: Date.now(),
            });
          }
        }
      }
    }

    if (bestBlob && (bestBlob.size < file.size || file.size > maxBytes)) {
      const baseName = file.name.replace(/\.[^.]+$/, "") || "photo";
      const ext = bestBlob.type === "image/webp" ? "webp" : "jpg";
      return new File([bestBlob], `${baseName}.${ext}`, {
        type: bestBlob.type || outputMime,
        lastModified: Date.now(),
      });
    }

    return file;
  } catch {
    return file;
  } finally {
    decoded?.cleanup();
  }
}
