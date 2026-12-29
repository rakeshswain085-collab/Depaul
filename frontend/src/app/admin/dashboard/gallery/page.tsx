import { redirect } from "next/navigation";
import { hasAdminPermission } from "@/lib/admin-permissions";
import { getCurrentAdmin } from "@/lib/auth";
import { query } from "@/lib/database";
import GalleryManager, {
  type CampusFacilityChoice,
  type GalleryPhoto,
} from "./gallery-manager";

export const dynamic = "force-dynamic";

type GalleryRow = {
  id: string;
  year: number;
  category: string;
  title: string;
  caption: string;
  imageUrl: string;
  createdAt: Date | string;
};

export default async function AdminGalleryPage() {
  const admin = await getCurrentAdmin();
  if (!admin) redirect("/admin/login");
  if (admin.mustChangePassword) redirect("/admin/change-password");
  if (!hasAdminPermission(admin, "gallery")) redirect("/admin/dashboard");

  let initialPhotos: GalleryPhoto[] | undefined;
  let initialFacilities: CampusFacilityChoice[] | undefined;
  let initialError = "";

  const [photosResult, facilitiesResult] = await Promise.allSettled([
    query<GalleryRow>(
      `select id, year, category, title, caption, image_url as "imageUrl",
              created_at as "createdAt"
       from gallery
       order by year desc, created_at desc`,
    ),
    query<CampusFacilityChoice>(
      `select id, photo_category as "photoCategory", title
       from campus_facilities
       order by sort_order asc, title asc`,
    ),
  ]);

  if (photosResult.status === "fulfilled") {
    initialPhotos = photosResult.value.rows.map((row) => ({
      _id: row.id,
      id: row.id,
      year: row.year,
      category: row.category,
      title: row.title,
      caption: row.caption,
      imageUrl: row.imageUrl,
      createdAt: new Date(row.createdAt).toISOString(),
    }));
  } else {
    console.error("Admin gallery SSR load error:", photosResult.reason);
    initialError = "Failed to load gallery photos.";
  }

  if (facilitiesResult.status === "fulfilled") {
    initialFacilities = facilitiesResult.value.rows;
  } else {
    initialFacilities = [];
  }

  return (
    <GalleryManager
      initialPhotos={initialPhotos}
      initialFacilities={initialFacilities}
      initialError={initialError}
    />
  );
}
