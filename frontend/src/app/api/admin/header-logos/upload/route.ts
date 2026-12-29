import { randomUUID } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import sharp from "sharp";
import { hasAdminPermission } from "@/lib/admin-permissions";
import { requireAdminAuthorization } from "@/lib/auth";
import { publicStorageUrl, uploadStorageFile } from "@/lib/storage";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const MAX_LOGO_SIZE = 25 * 1024 * 1024;

function fail(message: string, status = 400) {
  return NextResponse.json({ success: false, message }, { status });
}

export async function POST(request: NextRequest) {
  try {
    const auth = await requireAdminAuthorization();
    if (!auth.ok) return auth.response;

    if (
      !hasAdminPermission(auth.admin, "settings") &&
      !hasAdminPermission(auth.admin, "web-design")
    ) {
      return fail("You do not have permission to upload header logos.", 403);
    }

    const formData = await request.formData();
    const file = formData.get("file");

    if (!(file instanceof File) || file.size < 1) {
      return fail("Select a logo image file to upload.");
    }
    if (file.size > MAX_LOGO_SIZE) {
      return fail("Logo image files must be 25 MB or smaller.");
    }
    if (!file.type.startsWith("image/")) {
      return fail("Only image files (PNG, JPG, WebP, SVG, GIF) can be uploaded.");
    }

    const input = Buffer.from(await file.arrayBuffer());
    let output: Buffer;
    try {
      output = await sharp(input, { limitInputPixels: 100_000_000 })
        .rotate()
        .resize({
          width: 640,
          height: 320,
          fit: "inside",
          withoutEnlargement: true,
        })
        .webp({ quality: 92, alphaQuality: 100, effort: 4 })
        .toBuffer();
    } catch {
      return fail("The selected file is not a valid or supported image.");
    }

    const storagePath = `header-logos/${randomUUID()}.webp`;
    await uploadStorageFile(
      "site-images",
      storagePath,
      new Uint8Array(output),
      "image/webp",
    );

    return NextResponse.json({
      success: true,
      imageUrl: publicStorageUrl("site-images", storagePath),
      originalSize: input.byteLength,
      optimizedSize: output.byteLength,
    });
  } catch (error) {
    console.error("Header logo upload failed:", error);
    return fail(
      error instanceof Error ? error.message : "Unable to upload header logo.",
      500,
    );
  }
}
