import { ADMISSION, MESSAGES } from "@/lib/content";
import { APP_DOWNLOAD, OPENING_HOURS, SCHOOL } from "@/lib/site";

const DEFAULT_CHAIRMAN = MESSAGES.find((item) => item.role === "chairman");
const DEFAULT_PRINCIPAL = MESSAGES.find((item) => item.role === "principal");

export type HeaderLogoItem = {
  id: string;
  title: string;
  imageUrl: string;
  linkUrl: string;
  enabled: boolean;
};

export const DEFAULT_HEADER_LOGOS: HeaderLogoItem[] = [
  {
    id: "g20-india",
    title: "G20 India",
    imageUrl: "/images/badges/g20-india.svg",
    linkUrl: "",
    enabled: true,
  },
  {
    id: "amrit-mahotsav",
    title: "Azadi Ka Amrit Mahotsav",
    imageUrl: "/images/badges/amrit-mahotsav.svg",
    linkUrl: "",
    enabled: true,
  },
  {
    id: "swachh-bharat",
    title: "Swachh Bharat Abhiyan",
    imageUrl: "/images/badges/swachh-bharat.svg",
    linkUrl: "",
    enabled: true,
  },
  {
    id: "digital-cbse",
    title: "Digital CBSE",
    imageUrl: "/images/badges/digital-cbse.svg",
    linkUrl: "https://www.cbse.gov.in/",
    enabled: true,
  },
];

export type WebsiteSettings = {
  schoolName: string;
  logoName: string;
  shortName: string;
  tagline: string;
  established: string;
  affiliation: string;
  board: string;
  address: string;
  phone: string;
  email: string;
  youtube: string;
  facebook: string;
  twitter: string;
  instagram: string;
  whatsapp: string;
  magazine: string;
  headerLogos: HeaderLogoItem[];
  mapQuery: string;
  schoolLat: number | null;
  schoolLng: number | null;
  mondayFridayHours: string;
  saturdayHours: string;
  sundayHours: string;
  admissionIntro: string;
  admissionApplication: string;
  admissionSchedule: string;
  admissionDocuments: string;
  admissionContact: string;
  appVersion: string;
  playStoreUrl: string;
  appStoreUrl: string;
  iosDirectUrl: string;
  chairmanName: string;
  chairmanDesignation: string;
  chairmanHeading: string;
  chairmanBody: string;
  principalName: string;
  principalDesignation: string;
  principalHeading: string;
  principalBody: string;
  staffIdPrefix: string;
  staffEmailDomain: string;
};

type StringWebsiteSettingKey = Exclude<
  keyof WebsiteSettings,
  "headerLogos" | "schoolLat" | "schoolLng"
>;

export const DEFAULT_WEBSITE_SETTINGS: WebsiteSettings = {
  schoolName: SCHOOL.name,
  logoName: SCHOOL.name,
  shortName: SCHOOL.shortName,
  tagline: SCHOOL.tagline,
  established: SCHOOL.established,
  affiliation: SCHOOL.affiliation,
  board: SCHOOL.board,
  address: SCHOOL.address,
  phone: SCHOOL.phone,
  email: SCHOOL.email,
  youtube: SCHOOL.youtube,
  facebook: SCHOOL.facebook,
  twitter: "",
  instagram: SCHOOL.instagram,
  whatsapp: SCHOOL.whatsapp,
  magazine: SCHOOL.magazine,
  headerLogos: DEFAULT_HEADER_LOGOS.map((item) => ({ ...item })),
  mapQuery: SCHOOL.mapQuery,
  schoolLat: null,
  schoolLng: null,
  mondayFridayHours: OPENING_HOURS[0]?.hours ?? "9:30 AM – 3:30 PM",
  saturdayHours: OPENING_HOURS[1]?.hours ?? "9:30 AM – 1:30 PM",
  sundayHours: OPENING_HOURS[2]?.hours ?? "Closed",
  admissionIntro: ADMISSION.admission_intro,
  admissionApplication: ADMISSION.admission_application,
  admissionSchedule: ADMISSION.admission_schedule,
  admissionDocuments: ADMISSION.admission_documents,
  admissionContact: ADMISSION.admission_contact,
  appVersion: APP_DOWNLOAD.version,
  playStoreUrl: APP_DOWNLOAD.playStoreUrl,
  appStoreUrl: APP_DOWNLOAD.appStoreUrl,
  iosDirectUrl: APP_DOWNLOAD.iosDirectUrl,
  chairmanName: DEFAULT_CHAIRMAN?.name ?? "Mr. Ashok Padhy",
  chairmanDesignation: DEFAULT_CHAIRMAN?.designation ?? "Chairman",
  chairmanHeading:
    DEFAULT_CHAIRMAN?.heading ?? "A Message to Our Students and Parents",
  chairmanBody: DEFAULT_CHAIRMAN?.body ?? "",
  principalName: DEFAULT_PRINCIPAL?.name ?? "Ms. Rajani Panda",
  principalDesignation: DEFAULT_PRINCIPAL?.designation ?? "Principal",
  principalHeading:
    DEFAULT_PRINCIPAL?.heading ?? "A Message to Our Students and Parents",
  principalBody: DEFAULT_PRINCIPAL?.body ?? "",
  staffIdPrefix: "SCH",
  staffEmailDomain: "school.local",
};

export function normalizeHeaderLogos(raw: unknown): HeaderLogoItem[] {
  if (!Array.isArray(raw)) {
    return DEFAULT_HEADER_LOGOS.map((item) => ({ ...item }));
  }

  const result: HeaderLogoItem[] = [];
  const seenIds = new Set<string>();

  for (let i = 0; i < raw.length && result.length < 12; i++) {
    const item = raw[i];
    if (!item || typeof item !== "object") continue;
    const obj = item as Record<string, unknown>;

    const rawId =
      typeof obj.id === "string" ? obj.id.trim().slice(0, 64) : `logo-${i + 1}`;
    const safeId =
      rawId.replace(/[^a-zA-Z0-9._-]/g, "-") || `logo-${i + 1}`;
    const uniqueId = seenIds.has(safeId) ? `${safeId}-${i + 1}` : safeId;
    seenIds.add(uniqueId);

    const title =
      typeof obj.title === "string"
        ? obj.title.trim().slice(0, 100)
        : `Partner Logo ${result.length + 1}`;
    const imageUrl =
      typeof obj.imageUrl === "string" ? obj.imageUrl.trim().slice(0, 600) : "";
    const linkUrl =
      typeof obj.linkUrl === "string" ? obj.linkUrl.trim().slice(0, 500) : "";
    const enabled = obj.enabled !== false && obj.enabled !== "false";

    result.push({
      id: uniqueId,
      title: title || `Partner Logo ${result.length + 1}`,
      imageUrl,
      linkUrl,
      enabled,
    });
  }

  return result;
}

export function normalizeStaffIdPrefix(raw: unknown): string {
  if (typeof raw !== "string") return DEFAULT_WEBSITE_SETTINGS.staffIdPrefix;
  return raw
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9._-]/g, "")
    .slice(0, 12);
}

export function normalizeStaffEmailDomain(raw: unknown): string {
  if (typeof raw !== "string") return DEFAULT_WEBSITE_SETTINGS.staffEmailDomain;
  const cleaned = raw
    .trim()
    .replace(/^@+/, "")
    .toLowerCase()
    .replace(/[^a-z0-9.-]/g, "")
    .slice(0, 120);
  return cleaned || DEFAULT_WEBSITE_SETTINGS.staffEmailDomain;
}

export function normalizeWebsiteSettings(
  raw: Record<string, unknown> | null | undefined,
): WebsiteSettings {
  const source = raw ?? {};
  const read = (key: StringWebsiteSettingKey, allowEmpty = false): string => {
    const val = source[key];
    if (typeof val !== "string") return DEFAULT_WEBSITE_SETTINGS[key];
    const trimmed = val.trim();
    if (!trimmed && !allowEmpty) return DEFAULT_WEBSITE_SETTINGS[key];
    return trimmed;
  };

  const schoolName = read("schoolName");
  const rawLogoName =
    typeof source.logoName === "string" ? source.logoName.trim() : "";

  return {
    schoolName,
    logoName: rawLogoName || schoolName,
    shortName: read("shortName"),
    tagline: read("tagline"),
    established: read("established"),
    affiliation: read("affiliation"),
    board: read("board"),
    address: read("address"),
    phone: read("phone"),
    email: read("email"),
    youtube: read("youtube", true),
    facebook: read("facebook", true),
    twitter: read("twitter", true),
    instagram: read("instagram", true),
    whatsapp: read("whatsapp", true),
    magazine: read("magazine", true),
    headerLogos: normalizeHeaderLogos(source.headerLogos),
    mapQuery: read("mapQuery"),
    ...normalizeSchoolCoordinates(source.schoolLat, source.schoolLng),
    mondayFridayHours: read("mondayFridayHours"),
    saturdayHours: read("saturdayHours"),
    sundayHours: read("sundayHours"),
    admissionIntro: read("admissionIntro"),
    admissionApplication: read("admissionApplication"),
    admissionSchedule: read("admissionSchedule"),
    admissionDocuments: read("admissionDocuments"),
    admissionContact: read("admissionContact"),
    appVersion: read("appVersion"),
    playStoreUrl: read("playStoreUrl", true),
    appStoreUrl: read("appStoreUrl", true),
    iosDirectUrl: read("iosDirectUrl", true),
    chairmanName: read("chairmanName"),
    chairmanDesignation: read("chairmanDesignation"),
    chairmanHeading: read("chairmanHeading"),
    chairmanBody: read("chairmanBody"),
    principalName: read("principalName"),
    principalDesignation: read("principalDesignation"),
    principalHeading: read("principalHeading"),
    principalBody: read("principalBody"),
    staffIdPrefix:
      typeof source.staffIdPrefix === "string"
        ? normalizeStaffIdPrefix(source.staffIdPrefix)
        : DEFAULT_WEBSITE_SETTINGS.staffIdPrefix,
    staffEmailDomain:
      typeof source.staffEmailDomain === "string"
        ? normalizeStaffEmailDomain(source.staffEmailDomain)
        : DEFAULT_WEBSITE_SETTINGS.staffEmailDomain,
  };
}

function normalizeSchoolCoordinates(
  rawLat: unknown,
  rawLng: unknown,
): { schoolLat: number | null; schoolLng: number | null } {
  if (
    rawLat === null ||
    rawLat === undefined ||
    rawLat === "" ||
    rawLng === null ||
    rawLng === undefined ||
    rawLng === ""
  ) {
    return { schoolLat: null, schoolLng: null };
  }
  const lat = Number(rawLat);
  const lng = Number(rawLng);
  if (
    !Number.isFinite(lat) ||
    !Number.isFinite(lng) ||
    lat < -90 ||
    lat > 90 ||
    lng < -180 ||
    lng > 180
  ) {
    return { schoolLat: null, schoolLng: null };
  }
  return {
    schoolLat: Number(lat.toFixed(6)),
    schoolLng: Number(lng.toFixed(6)),
  };
}

export function parseGoogleMapsCoordinates(
  input: string,
): { lat: number; lng: number } | null {
  const trimmed = input.trim();
  if (!trimmed) return null;

  // Match !3d<lat>!4d<lng>, @<lat>,<lng>, q=<lat>,<lng>, ll=<lat>,<lng>, or plain "lat, lng"
  const patterns = [
    /!3d(-?\d+(?:\.\d+)?)!4d(-?\d+(?:\.\d+)?)/,
    /@(-?\d+(?:\.\d+)?),\s*(-?\d+(?:\.\d+)?)/,
    /[?&](?:q|ll|query|center|destination)=(-?\d+(?:\.\d+)?)(?:,|%2C)\s*(-?\d+(?:\.\d+)?)/i,
    /^\s*(-?\d+(?:\.\d+)?)\s*[,;\s]\s*(-?\d+(?:\.\d+)?)\s*$/,
  ];

  for (const regex of patterns) {
    const match = trimmed.match(regex);
    if (!match) continue;
    const lat = Number(match[1]);
    const lng = Number(match[2]);
    if (
      Number.isFinite(lat) &&
      Number.isFinite(lng) &&
      lat >= -90 &&
      lat <= 90 &&
      lng >= -180 &&
      lng <= 180
    ) {
      return {
        lat: Number(lat.toFixed(6)),
        lng: Number(lng.toFixed(6)),
      };
    }
  }
  return null;
}

export function toPhoneEntries(
  phone: string,
): Array<{ display: string; href: string }> {
  const parts = phone
    .split(/[,/|]+/)
    .map((part) => part.trim())
    .filter(Boolean);

  if (parts.length === 0) {
    return [{ display: SCHOOL.phone, href: SCHOOL.phoneHref }];
  }

  return parts.map((display) => ({
    display,
    href: display.replace(/[^\d+]/g, "") || SCHOOL.phoneHref,
  }));
}

export function toPhoneHref(phone: string): string {
  return toPhoneEntries(phone)[0]?.href ?? SCHOOL.phoneHref;
}

export function buildMapsLinks(
  mapQuery: string,
  schoolLat?: number | null,
  schoolLng?: number | null,
) {
  const hasCoords =
    typeof schoolLat === "number" &&
    typeof schoolLng === "number" &&
    Number.isFinite(schoolLat) &&
    Number.isFinite(schoolLng);
  const queryText = hasCoords
    ? `${schoolLat},${schoolLng}`
    : mapQuery.trim() || SCHOOL.mapQuery;
  return {
    mapsLink: `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(queryText)}`,
    mapsEmbed: `https://maps.google.com/maps?q=${encodeURIComponent(queryText)}&t=&z=${hasCoords ? 16 : 14}&ie=UTF8&iwloc=&output=embed`,
  };
}
