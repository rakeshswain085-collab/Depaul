import { NextRequest, NextResponse } from "next/server";
import { query } from "@/lib/database";
import { downloadStorageFile } from "@/lib/storage";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type RouteContext = {
  params: Promise<{ id: string }>;
};

export async function GET(_request: NextRequest, context: RouteContext) {
  try {
    const { id } = await context.params;
    const cleanId = id.trim();
    if (!cleanId || cleanId.length > 100) {
      return NextResponse.json({ error: "Invalid image ID." }, { status: 400 });
    }

    const { rows } = await query<{ storagePath: string | null; imageUrl: string }>(
      `select storage_path as "storagePath", image_url as "imageUrl"
       from gallery
       where id = $1 or storage_path = $1
       limit 1`,
      [cleanId],
    );

    const row = rows[0];
    if (!row?.storagePath) {
      return NextResponse.json(
        { error: "Image not found in Supabase storage." },
        { status: 404 },
      );
    }

    const file = await downloadStorageFile("gallery-images", row.storagePath);
    if (!file) {
      return NextResponse.json({ error: "Image not found." }, { status: 404 });
    }

    const contentType = file.headers.get("content-type") || "image/webp";
    const bytes = await file.arrayBuffer();

    return new NextResponse(bytes, {
      status: 200,
      headers: {
        "Content-Type": contentType,
        "Content-Length": String(bytes.byteLength),
        "Content-Disposition": "inline",
        "X-Content-Type-Options": "nosniff",
        "Cache-Control": "public, max-age=3600",
      },
    });
  } catch (error) {
    console.error("Gallery image API error:", error);
    return NextResponse.json(
      { error: "Unable to load image." },
      { status: 500 },
    );
  }
}
