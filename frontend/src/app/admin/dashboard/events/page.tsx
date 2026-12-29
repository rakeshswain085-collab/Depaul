import { redirect } from "next/navigation";
import { hasAdminPermission } from "@/lib/admin-permissions";
import { getCurrentAdmin } from "@/lib/auth";
import { query } from "@/lib/database";
import EventsManager, { type SchoolEvent } from "./events-manager";

export const dynamic = "force-dynamic";

type EventRow = {
  _id: string;
  title: string;
  description: string;
  eventDate: string;
  venue: string;
  imageUrl: string;
  status: "Upcoming" | "Completed";
  published: boolean;
  createdAt: Date | string;
  updatedAt: Date | string;
};

export default async function AdminEventsPage() {
  const admin = await getCurrentAdmin();
  if (!admin) redirect("/admin/login");
  if (admin.mustChangePassword) redirect("/admin/change-password");
  if (!hasAdminPermission(admin, "events")) redirect("/admin/dashboard");

  let initialEvents: SchoolEvent[] | undefined;
  let initialError = "";

  try {
    const { rows } = await query<EventRow>(
      `select id as "_id", title, description,
              event_date::text as "eventDate", venue, image_url as "imageUrl",
              status, published, created_at as "createdAt", updated_at as "updatedAt"
       from school_events
       order by event_date desc, created_at desc`,
    );
    initialEvents = rows.map((row) => ({
      ...row,
      createdAt: new Date(row.createdAt).toISOString(),
      updatedAt: new Date(row.updatedAt).toISOString(),
    }));
  } catch (error) {
    console.error("Admin events SSR load error:", error);
    initialError = "Unable to load events.";
  }

  return (
    <EventsManager
      initialEvents={initialEvents}
      initialError={initialError}
    />
  );
}
