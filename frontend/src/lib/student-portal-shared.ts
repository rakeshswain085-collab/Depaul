import { isValidSchoolClass, SCHOOL_CLASSES } from "@/lib/school-classes";

const ROMAN_TO_CLASS: Record<string, string> = {
  I: "1",
  II: "2",
  III: "3",
  IV: "4",
  V: "5",
  VI: "6",
  VII: "7",
  VIII: "8",
  IX: "9",
  X: "10",
  XI: "11",
  XII: "12",
};

export const DEFAULT_ACADEMIC_YEARS = [
  "2026-27",
  "2025-26",
  "2024-25",
  "2023-24",
  "2022-23",
] as const;

export function normalizeStudentEmailDomain(raw: unknown): string {
  if (typeof raw !== "string") return "student.school.local";
  const cleaned = raw
    .trim()
    .toLowerCase()
    .replace(/^@+/, "")
    .replace(/[^a-z0-9.-]/g, "");
  if (!cleaned || !/^[a-z0-9.-]+\.[a-z]{2,}$/.test(cleaned)) {
    return "student.school.local";
  }
  return cleaned;
}

export function defaultStudentEmailDomainFromSettings(
  staffEmailDomain: string,
): string {
  const clean = normalizeStudentEmailDomain(staffEmailDomain);
  if (clean.startsWith("student.") || clean.startsWith("students.")) {
    return clean;
  }
  return `student.${clean}`;
}

export function normalizeStudentClassName(raw: unknown): string {
  if (typeof raw !== "string" && typeof raw !== "number") return "";
  const trimmed = String(raw).trim();
  if (!trimmed) return "";

  if (isValidSchoolClass(trimmed)) return trimmed;

  const compact = trimmed.toUpperCase().replace(/[.\s_-]+/g, "");
  if (compact === "PRENURSERY" || compact === "PRE" || compact === "PN") {
    return "Pre-Nursery";
  }
  if (compact === "NURSERY" || compact === "NUR") return "Nursery";
  if (compact === "LKG" || compact === "LOWERKG") return "LKG";
  if (compact === "UKG" || compact === "UPPERKG") return "UKG";

  const withoutPrefix = trimmed
    .replace(/^(?:class|std|grade|cl)[\s.:-]*/i, "")
    .trim()
    .toUpperCase();

  if (ROMAN_TO_CLASS[withoutPrefix]) {
    return ROMAN_TO_CLASS[withoutPrefix];
  }

  const numMatch = withoutPrefix.match(/^0*(\d{1,2})(?:TH|ST|ND|RD)?$/);
  if (numMatch) {
    const candidate = numMatch[1];
    if (isValidSchoolClass(candidate)) return candidate;
  }

  for (const item of SCHOOL_CLASSES) {
    if (
      item.label.toLowerCase() === trimmed.toLowerCase() ||
      item.value.toLowerCase() === trimmed.toLowerCase()
    ) {
      return item.value;
    }
  }

  return trimmed.slice(0, 40);
}

export function normalizeAcademicYear(raw: unknown): string {
  if (typeof raw !== "string" && typeof raw !== "number") return "";
  const value = String(raw).trim();
  if (!value) return "";

  const shortMatch = value.match(/^(\d{4})\s*[-/]\s*(\d{2})$/);
  if (shortMatch) {
    return `${shortMatch[1]}-${shortMatch[2]}`;
  }

  const longMatch = value.match(/^(\d{4})\s*[-/]\s*(\d{4})$/);
  if (longMatch) {
    return `${longMatch[1]}-${longMatch[2].slice(-2)}`;
  }

  const singleYear = value.match(/^(\d{4})$/);
  if (singleYear) {
    const start = Number(singleYear[1]);
    const next = String((start + 1) % 100).padStart(2, "0");
    return `${start}-${next}`;
  }

  return value.slice(0, 20);
}
