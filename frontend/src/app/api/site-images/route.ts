import { NextResponse } from "next/server";
import { DEFAULT_SITE_IMAGES } from "@/lib/site-images";
import { getInitialSiteImages } from "@/lib/website-settings";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const images = await getInitialSiteImages();

    return NextResponse.json(
      { success: true, images },
      { headers: { "Cache-Control": "no-store, max-age=0" } },
    );
  } catch (error) {
    console.error("Website images GET failed:", error);
    return NextResponse.json(
      {
        success: true,
        images: DEFAULT_SITE_IMAGES,
        usingDefaults: true,
        warning: "Saved website images are unavailable; showing the default images.",
      },
      { headers: { "Cache-Control": "no-store, max-age=0" } },
    );
  }
}
