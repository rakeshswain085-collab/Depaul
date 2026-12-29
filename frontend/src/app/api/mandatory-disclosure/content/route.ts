
import { revalidatePath } from "next/cache";
import { NextRequest, NextResponse } from "next/server";
import { query } from "@/lib/database";
import { getCurrentAdmin } from "@/lib/auth";
import { DISCLOSURE_CATEGORIES, type DisclosureContent } from "@/lib/mandatory-disclosure";
import {
  DEFAULT_DISCLOSURE_CONTENT,
  extractDisclosureLeaderNames,
  getMandatoryDisclosureContentRecord,
  invalidateDisclosureContentCache,
} from "@/lib/mandatory-disclosure-content";
import { syncLeaderNamesToWebsiteSettings } from "@/lib/website-settings";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const CONTENT_KEY = "main";

function isObject(value: unknown): value is Record<string, unknown> {
  return (
    typeof value === "object" &&
    value !== null &&
    !Array.isArray(value)
  );
}

function validateBoardResults(value: unknown): boolean {
  if (!Array.isArray(value)) return false;

  const countsByClass = new Map<string, number>();
  const yearsByClass = new Set<string>();

  for (const result of value) {
    if (!isObject(result)) return false;
    if (
      result.className !== "Class X" &&
      result.className !== "Class XII"
    ) {
      return false;
    }

    const className = result.className;
    const classCount = (countsByClass.get(className) ?? 0) + 1;
    if (classCount > 3) return false;
    countsByClass.set(className, classCount);

    if (
      typeof result.year !== "string" ||
      typeof result.published !== "boolean"
    ) {
      return false;
    }

    const counts: unknown[] = [
      result.registeredStudents,
      result.passedStudents,
      result.compartmentStudents,
    ];
    if (
      counts.some(
        (count) =>
          count !== null &&
          (typeof count !== "number" ||
            !Number.isInteger(count) ||
            count < 0),
      )
    ) {
      return false;
    }

    const year = result.year.trim();
    if (result.published) {
      if (!/^\d{4}$/.test(year)) return false;

      const registered = result.registeredStudents;
      const passed = result.passedStudents;
      const compartment = result.compartmentStudents;
      if (
        typeof registered !== "number" ||
        registered < 1 ||
        typeof passed !== "number" ||
        passed < 0 ||
        passed > registered ||
        typeof compartment !== "number" ||
        compartment < 0 ||
        compartment > registered
      ) {
        return false;
      }
    }

    if (year) {
      const identity = `${className}:${year}`;
      if (yearsByClass.has(identity)) return false;
      yearsByClass.add(identity);
    }
  }

  return true;
}

function validateContent(body: unknown): body is Record<string, unknown> {
  if (!isObject(body)) return false;

  const sections = [
    "generalInformation",
    "documentsAndCertifications",
    "resultsAndAcademics",
    "staffInformation",
    "schoolInfrastructure",
    "campusInspection",
  ];

  if (!sections.every((section) => isObject(body[section]))) return false;

  const resultsAndAcademics = body.resultsAndAcademics;
  if (!isObject(resultsAndAcademics)) return false;
  return (
    !("boardResults" in resultsAndAcademics) ||
    validateBoardResults(resultsAndAcademics.boardResults)
  );
}

export async function GET() {
  try {
    const { content, published } =
      await getMandatoryDisclosureContentRecord();

    if (!published) {
      return NextResponse.json({
        success: true,
        data: null,
        categories: DISCLOSURE_CATEGORIES,
      });
    }

    return NextResponse.json({
      success: true,
      data: content,
      categories: DISCLOSURE_CATEGORIES,
    });
  } catch (error) {
    console.error("Disclosure content GET error:", error);

    return NextResponse.json(
      {
        success: false,
        message: "Unable to load disclosure content.",
      },
      { status: 500 }
    );
  }
}

export async function PUT(request: NextRequest) {
  try {
    const admin = await getCurrentAdmin();
    if (!admin) {
      return NextResponse.json(
        { success: false, message: "Unauthorized." },
        { status: 401 },
      );
    }

    const body: unknown = await request.json();

    if (!validateContent(body)) {
      return NextResponse.json(
        {
          success: false,
          message:
            "Invalid disclosure content. Check that all six sections are present and each published board result has valid figures, with no more than three unique years per class.",
        },
        { status: 400 }
      );
    }

    const input = body;
    const now = new Date();

    const content = {
      generalInformation: input.generalInformation,
      documentsAndCertifications: input.documentsAndCertifications,
      resultsAndAcademics: input.resultsAndAcademics,
      staffInformation: input.staffInformation,
      schoolInfrastructure: input.schoolInfrastructure,
      campusInspection: input.campusInspection,
    } as DisclosureContent;

    await query(
      `insert into mandatory_disclosure_content (key, payload, created_at, updated_at)
       values ($1, $2::jsonb, $3, $3)
       on conflict (key) do update
       set payload = excluded.payload, updated_at = excluded.updated_at`,
      [CONTENT_KEY, JSON.stringify(content), now],
    );

    invalidateDisclosureContentCache();

    const { chairmanName, principalName } = extractDisclosureLeaderNames(
      { ...DEFAULT_DISCLOSURE_CONTENT, ...content },
    );
    await syncLeaderNamesToWebsiteSettings({
      chairmanName,
      principalName,
      updatedBy: admin.name || admin.email,
    });

    revalidatePath("/", "layout");
    revalidatePath("/");
    revalidatePath("/about");
    revalidatePath("/affiliation");
    revalidatePath("/mandatory-disclosure");

    return NextResponse.json({
      success: true,
      message: "All six disclosure sections have been saved.",
      data: content,
      updatedAt: now.toISOString(),
    });
  } catch (error) {
    console.error("Disclosure content PUT error:", error);

    return NextResponse.json(
      {
        success: false,
        message: "Unable to save disclosure content.",
      },
      { status: 500 }
    );
  }
}
