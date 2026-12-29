import { redirect } from "next/navigation";
import { hasAdminPermission } from "@/lib/admin-permissions";
import { getCurrentAdmin } from "@/lib/auth";
import { query } from "@/lib/database";
import NoticesManager, { type Notice } from "./notices-manager";

export const dynamic = "force-dynamic";

type NoticeRow = {
  _id: string;
  title: string;
  description: string;
  date: string;
  pdfUrl: string;
  published: boolean;
  isLatest: boolean;
  createdAt: Date | string;
};

export default async function NoticesAdminPage() {
  const admin = await getCurrentAdmin();
  if (!admin) redirect("/admin/login");
  if (admin.mustChangePassword) redirect("/admin/change-password");
  if (!hasAdminPermission(admin, "notices")) redirect("/admin/dashboard");

  let initialNotices: Notice[] | undefined;
  let initialError = "";

  try {
    const { rows } = await query<NoticeRow>(
      `select id as "_id", title, description, notice_date as date,
              pdf_url as "pdfUrl", published, is_latest as "isLatest",
              created_at as "createdAt"
       from notices
       order by is_latest desc, notice_date desc, created_at desc`,
    );
    initialNotices = rows.map((row) => ({
      ...row,
      createdAt: new Date(row.createdAt).toISOString(),
    }));
  } catch (error) {
    console.error("Admin notices SSR load error:", error);
    initialError = "Unable to load notices.";
  }

  return (
    <NoticesManager
      initialNotices={initialNotices}
      initialError={initialError}
    />
  );
}
