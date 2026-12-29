import { randomUUID } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import sharp from "sharp";
import { requireAdminAuthorization } from "@/lib/auth";
import { publicStorageUrl, uploadStorageFile } from "@/lib/storage";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const MAX_IMAGE_SIZE = 100 * 1024 * 1024;

function fail(message: string, status = 400) {
  return NextResponse.json({ success: false, message }, { status });
}

export async function POST(request: NextRequest) {
  try {
    const auth = await requireAdminAuthorization("web-design");
    if (!auth.ok) return auth.response;

    const formData = await request.formData();
    const file = formData.get("file");

    if (!(file instanceof File) || file.size < 1) {
      return fail("Select an image file to upload.");
    }
    if (file.size > MAX_IMAGE_SIZE) {
      return fail("Image files must be 100 MB or smaller.");
    }
    if (!file.type.startsWith("image/")) {
      return fail("Only image files can be uploaded.");
    }

    const input = Buffer.from(await file.arrayBuffer());
    let output: Buffer;
    try {
      output = await sharp(input, { limitInputPixels: 200_000_000 })
        .rotate()
        .resize({
          width: 2400,
          height: 2400,
          fit: "inside",
          withoutEnlargement: true,
        })
        .webp({ quality: 82, effort: 4 })
        .toBuffer();
    } catch {
      return fail("The selected file is not a valid image.");
    }

    const storagePath = `custom/${randomUUID()}.webp`;
    await uploadStorageFile(
      "site-images",
      storagePath,
      new Uint8Array(output),
      "image/webp",
    );

    return NextResponse.json({
      success: true,
      imageUrl: publicStorageUrl("site-images", storagePath),
    });
  } catch (error) {
    console.error("Manual web design image upload failed:", error);
    return fail(
      error instanceof Error ? error.message : "Unable to upload image.",
      500,
    );
  }
}
