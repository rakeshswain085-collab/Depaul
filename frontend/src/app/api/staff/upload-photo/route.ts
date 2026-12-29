import {getCurrentAdmin} from "@/lib/auth";
import { randomUUID } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import sharp from "sharp";
import {
  publicStorageUrl,
  uploadStorageFile,
} from "@/lib/storage";
import { MAX_STAFF_PHOTO_SIZE, STAFF_PHOTO_BUCKET } from "@/lib/staff";

export const runtime = "nodejs";

export async function POST(request: NextRequest) {
 if(!await getCurrentAdmin())return new Response(null,{status:403});
  try {
    const form = await request.formData();
    const file = form.get("file");

    if (!(file instanceof File) || file.size <= 0) {
      return NextResponse.json({ error: "Choose a photo to upload." }, { status: 400 });
    }
    if (file.size > MAX_STAFF_PHOTO_SIZE) {
      return NextResponse.json(
        { error: "Photo exceeds the 100 MB server upload limit." },
        { status: 400 },
      );
    }

    const input = Buffer.from(await file.arrayBuffer());
    const image = sharp(input, { limitInputPixels: 200_000_000 });
    const metadata = await image.metadata().catch(() => null);

    if (!metadata) {
      return NextResponse.json(
        { error: "Upload a valid JPG, PNG, WebP, or browser image." },
        { status: 400 },
      );
    }

    if (!metadata.format) {
      return NextResponse.json({ error: "The uploaded file is not a valid image." }, { status: 400 });
    }

    const output = await image
      .rotate()
      .resize({
        width: 1200,
        height: 1200,
        fit: "inside",
        withoutEnlargement: true,
      })
      .webp({ quality: 82, effort: 4 })
      .toBuffer();

    const photoId = `${randomUUID()}.webp`;
    await uploadStorageFile(STAFF_PHOTO_BUCKET, photoId, output, "image/webp");

    return NextResponse.json(
      {
        photoId,
        photoUrl: publicStorageUrl(STAFF_PHOTO_BUCKET, photoId),
        fileName: photoId,
        fileSize: output.byteLength,
      },
      { status: 201 },
    );
  } catch (error) {
    console.error("POST /api/staff/upload-photo:", error);
    return NextResponse.json({ error: "Unable to upload photo." }, { status: 500 });
  }
}
