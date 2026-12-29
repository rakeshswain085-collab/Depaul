import { redirect } from "next/navigation";
import { hasAdminPermission } from "@/lib/admin-permissions";
import { getCurrentAdmin } from "@/lib/auth";
import { query } from "@/lib/database";
import EnquiriesManager, {
  type Enquiry,
  type EnquiryStatus,
} from "./enquiries-manager";

export const dynamic = "force-dynamic";

type EnquiryRow = {
  id: string;
  name: string;
  phone: string;
  email: string;
  subject: string;
  message: string;
  status: EnquiryStatus;
  createdAt: Date | string;
  updatedAt: Date | string;
};

export default async function AdmissionEnquiriesPage() {
  const admin = await getCurrentAdmin();
  if (!admin) redirect("/admin/login");
  if (admin.mustChangePassword) redirect("/admin/change-password");
  if (!hasAdminPermission(admin, "enquiries")) redirect("/admin/dashboard");

  let initialEnquiries: Enquiry[] | undefined;
  let initialError = "";

  try {
    const { rows } = await query<EnquiryRow>(
      `select id, name, phone, email, subject, message, status,
              created_at as "createdAt", updated_at as "updatedAt"
       from admission_enquiries
       order by created_at desc`,
    );
    initialEnquiries = rows.map((row) => ({
      ...row,
      createdAt: new Date(row.createdAt).toISOString(),
      updatedAt: new Date(row.updatedAt).toISOString(),
    }));
  } catch (error) {
    console.error("Admin enquiries SSR load error:", error);
    initialError = "Unable to load admission enquiries.";
  }

  return (
    <EnquiriesManager
      initialEnquiries={initialEnquiries}
      initialError={initialError}
    />
  );
}
