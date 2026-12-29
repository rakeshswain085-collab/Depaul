import { NextRequest, NextResponse } from "next/server";
import { getCurrentAdmin } from "@/lib/auth";
import { query } from "@/lib/database";
import { toDisclosureResponse } from "@/lib/mandatory-disclosure";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function errorResponse(message: string, status = 400) {
  return NextResponse.json({ success: false, message }, { status });
}

type DisclosureRow = {
  id: string;
  title: string;
  category: string;
  description: string;
  academicYear: string;
  filePath: string;
  fileName: string;
  contentType: string;
  fileSize: number;
  published: boolean;
  createdAt: Date;
  updatedAt: Date;
};

export async function GET() {
  try {
    if (!(await getCurrentAdmin())) {
      return errorResponse("Unauthorized.", 401);
    }

    const { rows } = await query<DisclosureRow>(
      `select id, title, category, description,
              academic_year as "academicYear", file_path as "filePath",
              file_name as "fileName", content_type as "contentType",
              file_size as "fileSize", published,
              created_at as "createdAt", updated_at as "updatedAt"
       from mandatory_disclosures
       order by created_at desc`,
    );

    return NextResponse.json({
      success: true,
      data: rows.map((row) =>
        toDisclosureResponse({
          id: row.id,
          title: row.title,
          category: row.category,
          description: row.description,
          academicYear: row.academicYear,
          fileId: row.filePath,
          fileName: row.fileName,
          fileSize: row.fileSize,
          published: row.published,
          createdAt: row.createdAt,
          updatedAt: row.updatedAt,
        }),
      ),
    });
  } catch (error) {
    console.error("Mandatory disclosure GET failed:", error);
    return errorResponse("Unable to load disclosures.", 500);
  }
}

export async function POST(request: NextRequest) {
  try {
    if (!(await getCurrentAdmin())) {
      return errorResponse("Unauthorized.", 401);
    }

    const body = await request.json();

    const title = String(body.title ?? "").trim();
    const category = String(body.category ?? "").trim();
    const description = String(body.description ?? "").trim();
    const academicYear = String(body.academicYear ?? "").trim();
    const fileId = String(body.fileId ?? "").trim();
    const fileName = String(body.fileName ?? "").trim();
    const fileSize = Number(body.fileSize ?? 0);
    const published = body.published === true;

    if (!title || !category || !academicYear || !fileId || !fileName) {
      return errorResponse("Title, category, academic year, and uploaded PDF are required.");
    }

    if (title.length > 200 || category.length > 100 || description.length > 2000) {
      return errorResponse("One or more text fields are too long.");
    }

    if (
      fileId.includes("..") ||
      fileId.includes("/") ||
      fileId.includes("\\")
    ) {
      return errorResponse("Invalid uploaded file ID.");
    }

    if (!Number.isFinite(fileSize) || fileSize < 1 || fileSize > 10 * 1024 * 1024) {
      return errorResponse("The PDF must be smaller than 10 MB.");
    }

    const { rows } = await query<DisclosureRow>(
      `insert into mandatory_disclosures
         (title, category, description, academic_year, file_path, file_name, content_type, file_size, published)
       values ($1, $2, $3, $4, $5, $6, 'application/pdf', $7, $8)
       returning id, title, category, description,
                 academic_year as "academicYear", file_path as "filePath",
                 file_name as "fileName", content_type as "contentType",
                 file_size as "fileSize", published,
                 created_at as "createdAt", updated_at as "updatedAt"`,
      [
        title,
        category,
        description,
        academicYear,
        fileId,
        fileName,
        Math.trunc(fileSize),
        published,
      ],
    );

    const created = rows[0];
    return NextResponse.json(
      {
        success: true,
        data: toDisclosureResponse({
          id: created.id,
          title: created.title,
          category: created.category,
          description: created.description,
          academicYear: created.academicYear,
          fileId: created.filePath,
          fileName: created.fileName,
          fileSize: created.fileSize,
          published: created.published,
          createdAt: created.createdAt,
          updatedAt: created.updatedAt,
        }),
      },
      { status: 201 },
    );
  } catch (error) {
    console.error("Mandatory disclosure POST failed:", error);
    return errorResponse("Unable to save the disclosure.", 500);
  }
}
