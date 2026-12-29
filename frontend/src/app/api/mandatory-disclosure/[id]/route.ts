import { NextRequest, NextResponse } from "next/server";
import { getCurrentAdmin } from "@/lib/auth";
import { query } from "@/lib/database";
import { toDisclosureResponse } from "@/lib/mandatory-disclosure";
import { deleteStorageFile } from "@/lib/storage";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type RouteContext = {
  params: Promise<{ id: string }>;
};

function fail(message: string, status = 400) {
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

export async function PATCH(request: NextRequest, context: RouteContext) {
  try {
    if (!(await getCurrentAdmin())) {
      return fail("Unauthorized.", 401);
    }

    const { id } = await context.params;
    const cleanId = id.trim();
    if (!cleanId || cleanId.length > 80) return fail("Invalid disclosure ID.");

    const body = await request.json();
    const sets: string[] = ["updated_at = now()"];
    const values: unknown[] = [];

    if (body.title !== undefined) {
      const title = String(body.title).trim();
      if (!title || title.length > 200) return fail("Invalid title.");
      values.push(title);
      sets.push(`title = $${values.length}`);
    }

    if (body.category !== undefined) {
      const category = String(body.category).trim();
      if (!category || category.length > 100) return fail("Invalid category.");
      values.push(category);
      sets.push(`category = $${values.length}`);
    }

    if (body.description !== undefined) {
      const description = String(body.description).trim();
      if (description.length > 2000) return fail("Description is too long.");
      values.push(description);
      sets.push(`description = $${values.length}`);
    }

    if (body.academicYear !== undefined) {
      const academicYear = String(body.academicYear).trim();
      if (!academicYear || academicYear.length > 30) {
        return fail("Invalid academic year.");
      }
      values.push(academicYear);
      sets.push(`academic_year = $${values.length}`);
    }

    if (body.published !== undefined) {
      if (typeof body.published !== "boolean") {
        return fail("Published must be true or false.");
      }
      values.push(body.published);
      sets.push(`published = $${values.length}`);
    }

    values.push(cleanId);
    const { rows } = await query<DisclosureRow>(
      `update mandatory_disclosures
       set ${sets.join(", ")}
       where id = $${values.length}
       returning id, title, category, description,
                 academic_year as "academicYear", file_path as "filePath",
                 file_name as "fileName", content_type as "contentType",
                 file_size as "fileSize", published,
                 created_at as "createdAt", updated_at as "updatedAt"`,
      values,
    );

    const updated = rows[0];
    if (!updated) return fail("Disclosure not found.", 404);

    return NextResponse.json({
      success: true,
      data: toDisclosureResponse({
        id: updated.id,
        title: updated.title,
        category: updated.category,
        description: updated.description,
        academicYear: updated.academicYear,
        fileId: updated.filePath,
        fileName: updated.fileName,
        fileSize: updated.fileSize,
        published: updated.published,
        createdAt: updated.createdAt,
        updatedAt: updated.updatedAt,
      }),
    });
  } catch (error) {
    console.error("Mandatory disclosure PATCH failed:", error);
    return fail("Unable to update the disclosure.", 500);
  }
}

export async function DELETE(_request: NextRequest, context: RouteContext) {
  try {
    if (!(await getCurrentAdmin())) {
      return fail("Unauthorized.", 401);
    }

    const { id } = await context.params;
    const cleanId = id.trim();
    if (!cleanId || cleanId.length > 80) return fail("Invalid disclosure ID.");

    const { rows } = await query<{ filePath: string }>(
      `delete from mandatory_disclosures where id = $1 returning file_path as "filePath"`,
      [cleanId],
    );

    const deleted = rows[0];
    if (!deleted) return fail("Disclosure not found.", 404);

    if (deleted.filePath) {
      const { rows: stillUsed } = await query<{ id: string }>(
        `select id from mandatory_disclosures where file_path = $1 limit 1`,
        [deleted.filePath],
      );
      if (stillUsed.length === 0) {
        try {
          await deleteStorageFile("mandatory-disclosure-files", deleted.filePath);
        } catch (error) {
          console.error("Could not delete disclosure file from storage:", error);
        }
      }
    }

    return NextResponse.json({ success: true, message: "Disclosure deleted." });
  } catch (error) {
    console.error("Mandatory disclosure DELETE failed:", error);
    return fail("Unable to delete the disclosure.", 500);
  }
}
