export type AdminRole = "superadmin" | "admin";

export type AdminPermissionKey =
  | "images"
  | "notices"
  | "events"
  | "facilities"
  | "gallery"
  | "mandatory-disclosure"
  | "book-list"
  | "enquiries"
  | "exam-results"
  | "students"
  | "staff-information"
  | "leadership-messages"
  | "social-links"
  | "settings"
  | "web-design"
  | "accountant"
  | "principal"
  | "accounting";

export type AdminModuleDefinition = {
  key: AdminPermissionKey;
  title: string;
  description: string;
  href: string;
  featured?: boolean;
};

export const ADMIN_MODULES: readonly AdminModuleDefinition[] = [
  {
    key: "images",
    title: "Website Images",
    description: "Manage campus photos and leadership portraits.",
    href: "/admin/dashboard/images",
  },
  {
    key: "notices",
    title: "Notices",
    description: "Publish school announcements, circulars, and latest notices.",
    href: "/admin/dashboard/notices",
  },
  {
    key: "events",
    title: "Events",
    description: "Manage upcoming and completed school events.",
    href: "/admin/dashboard/events",
  },
  {
    key: "facilities",
    title: "Facilities",
    description: "Update campus facilities and school infrastructure cards.",
    href: "/admin/dashboard/facilities",
  },
  {
    key: "gallery",
    title: "Gallery",
    description: "Upload photos and add Google Drive photo and video links.",
    href: "/admin/dashboard/gallery",
  },
  {
    key: "mandatory-disclosure",
    title: "Mandatory Disclosure",
    description: "Manage required CBSE school documents and disclosure tables.",
    href: "/admin/dashboard/mandatory-disclosure",
  },
  {
    key: "book-list",
    title: "Book List",
    description: "Maintain class-wise booklists and academic year textbooks.",
    href: "/admin/dashboard/book-list",
  },
  {
    key: "staff-information",
    title: "Staff Information",
    description:
      "Manage School Leadership (Principal) and PGT, TGT, and PRT teacher profiles and photos.",
    href: "/admin/dashboard/staff-information",
  },
  {
    key: "leadership-messages",
    title: "Leadership Messages",
    description:
      "Edit Chairman & Principal names, portraits, and homepage leadership messages.",
    href: "/admin/dashboard/leadership-messages",
  },
  {
    key: "social-links",
    title: "Social & Top Bar Links",
    description:
      "Manage Top Bar 'Call Us @' phone numbers, Email, and YouTube, Facebook, X, Instagram, WhatsApp & Magazine links.",
    href: "/admin/dashboard/social-links",
  },
  {
    key: "enquiries",
    title: "Admission Enquiries",
    description:
      "Review enquiries submitted by parents and prospective students.",
    href: "/admin/dashboard/enquiries",
  },
  {
    key: "exam-results",
    title: "Exam Results",
    description:
      "Upload Excel marksheets, review student marks, and publish or unpublish examination results.",
    href: "/admin/dashboard/exam-results",
    featured: true,
  },
  {
    key: "students",
    title: "Student Logins",
    description:
      "Generate student dashboard logins & temporary passwords singly, in bulk by class/year, or via Excel upload.",
    href: "/admin/dashboard/students",
    featured: true,
  },
  {
    key: "settings",
    title: "Website Settings",
    description:
      "Manage school details, logo, header partner logos (G20, Swachh Bharat, CBSE), website images, contact info, office hours, admission text, and app links.",
    href: "/admin/dashboard/settings",
  },
  {
    key: "web-design",
    title: "Manual Web Design",
    description:
      "Open the live public website in visual edit mode to edit text, images, colors, fonts, and layout directly.",
    href: "/admin/dashboard/web-design",
  },
  {
    key: "accountant",
    title: "Accountant Portal",
    description:
      "Access the Accountant dashboard, Tally ERP Connector, transactions, student fees, vouchers, and financial reports.",
    href: "/admin/dashboard/accountant",
    featured: true,
  },
  {
    key: "principal",
    title: "Principal Finance",
    description:
      "Monitor school fee collections, admissions, daily transactions, income/expenses, and approve financial requests.",
    href: "/admin/dashboard/principal",
    featured: true,
  },
  {
    key: "accounting",
    title: "Financial Control Panel",
    description:
      "Manage accounting settings, granular financial permissions, Tally connected devices, audit logs, and emergency revocation.",
    href: "/admin/dashboard/accounting",
    featured: true,
  },
] as const;

export const ADMIN_PERMISSION_KEYS = ADMIN_MODULES.map((item) => item.key);

const PERMISSION_SET = new Set<string>(ADMIN_PERMISSION_KEYS);

export function normalizePermissions(raw: unknown): AdminPermissionKey[] {
  if (!Array.isArray(raw)) return [];

  const unique = new Set<AdminPermissionKey>();
  for (const item of raw) {
    if (typeof item !== "string") continue;
    const mapped = item;
    if (PERMISSION_SET.has(mapped)) {
      unique.add(mapped as AdminPermissionKey);
    }
  }
  return [...unique];
}

export function hasAdminPermission(
  admin:
    { role: AdminRole; permissions?: readonly string[] } | null | undefined,
  permission: AdminPermissionKey | "superadmin",
): boolean {
  if (!admin) return false;
  if (admin.role === "superadmin") return true;
  if (permission === "superadmin") return false;
  if (!Array.isArray(admin.permissions)) return false;
  if (admin.permissions.includes(permission)) return true;
  if (permission === "web-design" && admin.permissions.includes("settings")) {
    return true;
  }
  if (
    permission === "leadership-messages" &&
    admin.permissions.includes("settings")
  ) {
    return true;
  }
  if (permission === "social-links" && admin.permissions.includes("settings")) {
    return true;
  }
  return false;
}

export function visibleAdminModules(admin: { role: AdminRole; permissions?: readonly string[] }) {
  const hasSettings = hasAdminPermission(admin, "settings");
  return ADMIN_MODULES.filter(
    ({ key }) => !(key === "images" && hasSettings) && hasAdminPermission(admin, key),
  );
}

export function getPermissionForDashboardPath(
  pathname: string,
): AdminPermissionKey | "superadmin" | null {
  if (
    pathname === "/admin/dashboard/admins" ||
    pathname.startsWith("/admin/dashboard/admins/") ||
    pathname === "/admin/dashboard/security" ||
    pathname.startsWith("/admin/dashboard/security/")
  ) {
    return "superadmin";
  }

  for (const mod of ADMIN_MODULES) {
    if (pathname === mod.href || pathname.startsWith(`${mod.href}/`)) {
      return mod.key;
    }
  }

  return null;
}

export function getModuleByKey(key: string): AdminModuleDefinition | undefined {
  return ADMIN_MODULES.find((item) => item.key === key);
}
