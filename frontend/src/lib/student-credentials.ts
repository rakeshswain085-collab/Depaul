import { randomInt } from "node:crypto";
import { normalizeStudentEmailDomain } from "@/lib/student-portal-shared";

export {
  DEFAULT_ACADEMIC_YEARS,
  defaultStudentEmailDomainFromSettings,
  normalizeAcademicYear,
  normalizeStudentClassName,
  normalizeStudentEmailDomain,
} from "@/lib/student-portal-shared";

export function generateStudentTemporaryPassword(length = 8): string {
  const upper = "ABCDEFGHJKLMNPQRSTUVWXYZ";
  const lower = "abcdefghjkmnpqrstuvwxyz";
  const digits = "23456789";
  const symbols = "@#$%";
  const all = upper + lower + digits;

  const targetLen = Math.min(20, Math.max(6, Math.floor(length)));
  const chars = [
    upper[randomInt(upper.length)],
    lower[randomInt(lower.length)],
    digits[randomInt(digits.length)],
    symbols[randomInt(symbols.length)],
  ];

  while (chars.length < targetLen) {
    chars.push(all[randomInt(all.length)]);
  }

  for (let i = chars.length - 1; i > 0; i -= 1) {
    const j = randomInt(i + 1);
    [chars[i], chars[j]] = [chars[j], chars[i]];
  }

  return chars.join("");
}

function slugPart(value: string, maxLen: number, fallback: string): string {
  const cleaned = value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "")
    .slice(0, maxLen);
  return cleaned || fallback;
}

export function generateUniqueStudentIdentity(params: {
  name: string;
  className: string;
  academicYear: string;
  idCardNumber?: string;
  rollNumber?: string;
  requestedEmail?: string;
  requestedLoginId?: string;
  emailDomain: string;
  takenEmails: Set<string>;
  takenLoginIds: Set<string>;
}): { email: string; loginId: string } {
  const domain = normalizeStudentEmailDomain(params.emailDomain);
  const yearSlug = slugPart(
    params.academicYear.replace(/^20/, ""),
    6,
    "26",
  ).toUpperCase();
  const classSlug = slugPart(params.className, 6, "CLS").toUpperCase();
  const nameSlugUpper = slugPart(params.name, 6, "STU").toUpperCase();
  const nameSlugLower = slugPart(params.name, 14, "student");
  const idCardSlugUpper = params.idCardNumber
    ? params.idCardNumber
        .trim()
        .toUpperCase()
        .replace(/[^A-Z0-9._-]+/g, "")
        .slice(0, 24)
    : "";
  const idCardSlugLower = params.idCardNumber
    ? params.idCardNumber
        .trim()
        .toLowerCase()
        .replace(/[^a-z0-9._-]+/g, "")
        .replace(/^\.+|\.+$/g, "")
        .slice(0, 32)
    : "";

  let loginId = params.requestedLoginId
    ? params.requestedLoginId.trim().toUpperCase()
    : "";

  if (!loginId) {
    const baseLoginId = idCardSlugUpper
      ? `STU-${idCardSlugUpper}`.slice(0, 36)
      : `STU-${yearSlug}-${classSlug}-${nameSlugUpper}-${randomInt(100, 999)}`;

    loginId = baseLoginId;
    let attempt = 0;
    while (params.takenLoginIds.has(loginId.toLowerCase())) {
      attempt += 1;
      const suffix = String(randomInt(100, 999));
      loginId = idCardSlugUpper
        ? `STU-${idCardSlugUpper.slice(0, 26)}-${suffix}`
        : `STU-${yearSlug}-${classSlug}-${nameSlugUpper}-${suffix}${attempt > 5 ? attempt : ""}`;
    }
  }
  params.takenLoginIds.add(loginId.toLowerCase());

  let email = params.requestedEmail
    ? params.requestedEmail.trim().toLowerCase()
    : "";

  if (!email) {
    const localBase = idCardSlugLower
      ? `${nameSlugLower.slice(0, 10)}.${idCardSlugLower}`
      : `${nameSlugLower}.${classSlug.toLowerCase()}.${yearSlug.toLowerCase()}`;
    const safeLocal =
      localBase.replace(/\.{2,}/g, ".").replace(/^\.+|\.+$/g, "") || "student";

    email = `${safeLocal}@${domain}`;
    let counter = 0;
    while (params.takenEmails.has(email.toLowerCase())) {
      counter += 1;
      const suffix = counter === 1 ? String(randomInt(10, 99)) : String(randomInt(100, 9999));
      email = `${safeLocal}.${suffix}@${domain}`;
    }
  }
  params.takenEmails.add(email.toLowerCase());

  return { email, loginId };
}
