import { NextRequest, NextResponse } from "next/server";
import { readLocalStorageFile } from "@/lib/storage";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const PUBLIC_LOCAL_BUCKETS = new Set([
  "site-images",
  "gallery-images",
  "staff-photos",
]);

type RouteContext = {
  params: Promise<{ bucket: string; path: string[] }>;
};

export async function GET(_request: NextRequest, context: RouteContext) {
  try {
    const { bucket, path } = await context.params;
    if (!PUBLIC_LOCAL_BUCKETS.has(bucket) || !Array.isArray(path) || path.length === 0) {
      return NextResponse.json({ message: "File not found." }, { status: 404 });
    }

    const objectPath = path.join("/");
    const file = await readLocalStorageFile(bucket, objectPath);
    if (!file) {
      return NextResponse.json({ message: "File not found." }, { status: 404 });
    }

    const bytes = await file.arrayBuffer();
    const contentType = file.headers.get("content-type") ?? "application/octet-stream";

    return new NextResponse(bytes, {
      status: 200,
      headers: {
        "Content-Type": contentType,
        "Content-Length": String(bytes.byteLength),
        "Cache-Control": "public, max-age=3600, stale-while-revalidate=86400",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch {
    return NextResponse.json({ message: "Unable to load file." }, { status: 400 });
  }
}
