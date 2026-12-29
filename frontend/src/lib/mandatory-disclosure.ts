export const DISCLOSURE_COLLECTION = "mandatory_disclosures";
export const DISCLOSURE_CONTENT_COLLECTION =
  "mandatory_disclosure_content";
export const DISCLOSURE_BUCKET = "mandatory-disclosure-files";
export const MAX_DISCLOSURE_FILE_SIZE = 10 * 1024 * 1024;

export const DISCLOSURE_CATEGORIES = [
  "General Information",
  "Documents & Certifications",
  "Results & Academics",
  "Staff Information",
  "School Infrastructure",
  "Campus Inspection",
] as const;

export type DisclosureCategory =
  (typeof DISCLOSURE_CATEGORIES)[number];

export type MandatoryDisclosure = {
  _id: string;
  title: string;
  category: string;
  description: string;
  academicYear: string;
  fileId: string;
  fileName: string;
  contentType: "application/pdf";
  fileSize: number;
  published: boolean;
  createdAt: string;
  updatedAt: string;
  fileUrl: string;
};

export type DisclosureField = {
  label: string;
  value: string;
};

export type DisclosureDocument = {
  title: string;
  description: string;
  fileId: string;
  fileName: string;
  published: boolean;
  academicYear?: string;
};

export type BoardExamResult = {
  year: string;
  className: "Class X" | "Class XII";
  registeredStudents: number | null;
  passedStudents: number | null;
  compartmentStudents: number | null;
  published: boolean;
};

export type DisclosureContent = {
  generalInformation: {
    title: string;
    description: string;
    fields: DisclosureField[];
  };

  documentsAndCertifications: {
    title: string;
    description: string;
    groups: {
      title: string;
      documents: DisclosureDocument[];
    }[];
  };

  resultsAndAcademics: {
    title: string;
    description: string;
    records: DisclosureDocument[];
    boardResults: BoardExamResult[];
  };

  staffInformation: {
    title: string;
    description: string;
    pgtTeachers: number;
    tgtTeachers: number;
    prtTeachers: number;
    principal: string;
    teacherStudentRatio: string;
    specialEducator: string;
    counsellor: string;
  };

  schoolInfrastructure: {
    title: string;
    description: string;
    campusArea: string;
    classrooms: number;
    classroomSize: string;
    scienceLabSize: string;
    computerLabSize: string;
    mathematicsLabSize: string;
    internetFacility: boolean;
    girlsToilets: number;
    boysToilets: number;
  };

  campusInspection: {
    title: string;
    description: string;
    videoUrl: string;
    published: boolean;
  };

  updatedAt?: Date;
};

function toStringValue(value: unknown, fallback = ""): string {
  if (value === null || value === undefined) {
    return fallback;
  }

  return String(value);
}

function toISOString(value: unknown): string {
  if (value instanceof Date && !Number.isNaN(value.getTime())) {
    return value.toISOString();
  }

  if (typeof value === "string" || typeof value === "number") {
    const date = new Date(value);
    if (!Number.isNaN(date.getTime())) {
      return date.toISOString();
    }
  }

  return new Date().toISOString();
}

export function toDisclosureResponse(
  doc: Record<string, unknown>,
): MandatoryDisclosure {
  const id = toStringValue(doc._id ?? doc.id);
  const fileId = toStringValue(doc.fileId ?? doc.filePath ?? doc.file_path);

  return {
    _id: id,
    title: toStringValue(doc.title),
    category: toStringValue(doc.category, "General Documents"),
    description: toStringValue(doc.description),
    academicYear: toStringValue(doc.academicYear ?? doc.academic_year),
    fileId,
    fileName: toStringValue(doc.fileName ?? doc.file_name),
    contentType: "application/pdf",
    fileSize: Number(doc.fileSize ?? doc.file_size ?? 0),
    published: doc.published === true,
    createdAt: toISOString(doc.createdAt ?? doc.created_at),
    updatedAt: toISOString(doc.updatedAt ?? doc.updated_at),
    fileUrl: id ? `/api/mandatory-disclosure/file/${encodeURIComponent(id)}` : "",
  };
}
