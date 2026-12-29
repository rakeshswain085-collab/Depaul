import "server-only";

import { cache } from "react";
import { query } from "@/lib/database";
import type { DisclosureContent } from "@/lib/mandatory-disclosure";

export const MANDATORY_DISCLOSURE_CONTENT_KEY = "main";

const CACHE_TTL_MS = 15_000;

type DisclosureContentRecord = {
  content: DisclosureContent;
  hasStoredRow: boolean;
  published: boolean;
};

declare global {
  var disclosureContentCache:
    | { fetchedAt: number; value: DisclosureContentRecord }
    | undefined;
}

export function invalidateDisclosureContentCache(): void {
  globalThis.disclosureContentCache = undefined;
}

export const DEFAULT_DISCLOSURE_CONTENT: DisclosureContent = {
  generalInformation: {
    title: "General Information",
    description:
      "Official information about De-Paul Senior Secondary School.",
    fields: [
      { label: "Name of the School", value: "De-Paul Senior Secondary School" },
      { label: "Affiliation Number", value: "1530153" },
      { label: "School Code", value: "15344" },
      { label: "Board", value: "Central Board of Secondary Education (CBSE)" },
      { label: "School Category", value: "Senior Secondary (Co-educational)" },
      { label: "Classes Offered", value: "Pre-Nursery to Class XII" },
      { label: "Year of Establishment", value: "2000" },
      {
        label: "Address",
        value:
          "Rankanath Vihar, College Square, Nuagam, Asika, Ganjam, Odisha – 761111",
      },
      { label: "District / State", value: "Ganjam, Odisha – 761111" },
      { label: "Principal", value: "Ms. Rajani Panda" },
      { label: "Chairman", value: "Mr. Ashok Padhy" },
      { label: "School Email", value: "depaulschoolaska@gmail.com" },
      { label: "School Telephone", value: "+91 94387 67946" },
      { label: "Nature of the School", value: "Private, Unaided" },
      { label: "Type of Management", value: "Society / Trust managed" },
    ],
  },

  documentsAndCertifications: {
    title: "Documents & Certificates",
    description:
      "Access the school's affiliation documents, statutory certificates and other mandatory records.",
    groups: [],
  },

  resultsAndAcademics: {
    title: "Results & Academics",
    description:
      "Academic information, examination results, school fees and committee records.",
    records: [
      {
        title: "Fee Structure of the School",
        description: "School fee details",
        fileId: "",
        fileName: "",
        published: false,
      },
      {
        title: "Annual Academic Calendar",
        description: "Academic schedule and important dates",
        fileId: "",
        fileName: "",
        published: false,
      },
      {
        title: "School Management Committee (SMC)",
        description: "List of committee members",
        fileId: "",
        fileName: "",
        published: false,
      },
      {
        title: "Parent Teacher Association (PTA)",
        description: "List of PTA members",
        fileId: "",
        fileName: "",
        published: false,
      },
      {
        title: "Last Three Years Board Examination Results",
        description: "CBSE board examination results",
        fileId: "",
        fileName: "",
        published: false,
      },
    ],
    boardResults: [],
  },

  staffInformation: {
    title: "Staff Information",
    description: "Teaching staff, school leadership and student-teacher ratio.",
    pgtTeachers: 6,
    tgtTeachers: 18,
    prtTeachers: 6,
    principal: "Ms. Rajani Panda",
    teacherStudentRatio: "1:21",
    specialEducator: "Ms. Narmada Senapati, TGT",
    counsellor: "Mr. Santosh Kumar Mishra, TGT",
  },

  schoolInfrastructure: {
    title: "School Infrastructure",
    description:
      "Campus area, classrooms, laboratories, sanitation facilities and digital connectivity.",
    campusArea: "8,305",
    classrooms: 19,
    classroomSize: "60.47",
    scienceLabSize: "87.79",
    computerLabSize: "60.47",
    mathematicsLabSize: "46.82",
    internetFacility: true,
    girlsToilets: 12,
    boysToilets: 8,
  },

  campusInspection: {
    title: "Explore Our School Infrastructure",
    description:
      "Watch the school inspection video covering the campus and infrastructure facilities of De-Paul Senior Secondary School.",
    videoUrl: "",
    published: true,
  },

  updatedAt: new Date(),
};

export function mergeDisclosureContent(
  stored: DisclosureContent | null | undefined,
): DisclosureContent {
  if (!stored) return DEFAULT_DISCLOSURE_CONTENT;
  return {
    ...DEFAULT_DISCLOSURE_CONTENT,
    ...stored,
    generalInformation: {
      ...DEFAULT_DISCLOSURE_CONTENT.generalInformation,
      ...stored.generalInformation,
      fields: Array.isArray(stored.generalInformation?.fields)
        ? stored.generalInformation.fields
        : DEFAULT_DISCLOSURE_CONTENT.generalInformation.fields,
    },
    documentsAndCertifications: {
      ...DEFAULT_DISCLOSURE_CONTENT.documentsAndCertifications,
      ...stored.documentsAndCertifications,
      groups: Array.isArray(stored.documentsAndCertifications?.groups)
        ? stored.documentsAndCertifications.groups
        : DEFAULT_DISCLOSURE_CONTENT.documentsAndCertifications.groups,
    },
    resultsAndAcademics: {
      ...DEFAULT_DISCLOSURE_CONTENT.resultsAndAcademics,
      ...stored.resultsAndAcademics,
      records: Array.isArray(stored.resultsAndAcademics?.records)
        ? stored.resultsAndAcademics.records
        : DEFAULT_DISCLOSURE_CONTENT.resultsAndAcademics.records,
      boardResults: stored.resultsAndAcademics?.boardResults ?? [],
    },
    staffInformation: {
      ...DEFAULT_DISCLOSURE_CONTENT.staffInformation,
      ...stored.staffInformation,
    },
    schoolInfrastructure: {
      ...DEFAULT_DISCLOSURE_CONTENT.schoolInfrastructure,
      ...stored.schoolInfrastructure,
    },
    campusInspection: {
      ...DEFAULT_DISCLOSURE_CONTENT.campusInspection,
      ...stored.campusInspection,
    },
  };
}

export const getMandatoryDisclosureContentRecord = cache(
  async (): Promise<DisclosureContentRecord> => {
    const cached = globalThis.disclosureContentCache;
    if (cached && Date.now() - cached.fetchedAt < CACHE_TTL_MS) {
      return cached.value;
    }

    try {
      const { rows } = await query<{ payload: DisclosureContent | null }>(
        "select payload from mandatory_disclosure_content where key = $1 limit 1",
        [MANDATORY_DISCLOSURE_CONTENT_KEY],
      );
      const stored = rows[0]?.payload;
      const content = mergeDisclosureContent(stored);
      const published =
        (stored as (DisclosureContent & { published?: boolean }) | null)
          ?.published !== false;

      const record: DisclosureContentRecord = {
        content,
        hasStoredRow: Boolean(stored),
        published,
      };
      globalThis.disclosureContentCache = {
        fetchedAt: Date.now(),
        value: record,
      };
      return record;
    } catch (error) {
      console.error("Unable to load mandatory disclosure content:", error);
      return {
        content: DEFAULT_DISCLOSURE_CONTENT,
        hasStoredRow: false,
        published: true,
      };
    }
  },
);

export function extractDisclosureLeaderNames(content: DisclosureContent): {
  chairmanName?: string;
  principalName?: string;
} {
  const fields = content.generalInformation?.fields ?? [];
  const chairmanField = fields.find(
    (item) => item.label.trim().toLowerCase() === "chairman",
  );
  const principalField = fields.find(
    (item) => item.label.trim().toLowerCase() === "principal",
  );

  const chairmanName = chairmanField?.value?.trim() || undefined;
  const principalName =
    principalField?.value?.trim() ||
    content.staffInformation?.principal?.trim() ||
    undefined;

  return { chairmanName, principalName };
}

export async function syncLeaderNamesToDisclosure(
  chairmanName: string,
  principalName: string,
): Promise<void> {
  const trimmedChairman = chairmanName.trim();
  const trimmedPrincipal = principalName.trim();
  if (!trimmedChairman && !trimmedPrincipal) return;

  try {
    const { content } = await getMandatoryDisclosureContentRecord();
    const fields = [...(content.generalInformation?.fields ?? [])];

    const upsertField = (label: string, value: string) => {
      if (!value) return;
      const idx = fields.findIndex(
        (item) => item.label.trim().toLowerCase() === label.toLowerCase(),
      );
      if (idx >= 0) {
        fields[idx] = { ...fields[idx], value };
      } else {
        fields.push({ label, value });
      }
    };

    upsertField("Principal", trimmedPrincipal);
    upsertField("Chairman", trimmedChairman);

    const nextPayload: DisclosureContent = {
      ...content,
      generalInformation: {
        ...content.generalInformation,
        fields,
      },
      staffInformation: {
        ...content.staffInformation,
        principal: trimmedPrincipal || content.staffInformation.principal,
      },
    };

    const now = new Date();
    await query(
      `insert into mandatory_disclosure_content (key, payload, created_at, updated_at)
       values ($1, $2::jsonb, $3, $3)
       on conflict (key) do update
       set payload = excluded.payload, updated_at = excluded.updated_at`,
      [MANDATORY_DISCLOSURE_CONTENT_KEY, JSON.stringify(nextPayload), now],
    );
    invalidateDisclosureContentCache();
  } catch (error) {
    console.error("Failed to sync leader names to disclosure content:", error);
  }
}
