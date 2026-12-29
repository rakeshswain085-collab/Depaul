import { records } from "../data";
import { getCurrentAdmin } from "@/lib/auth";
import { can, limit } from "@/lib/operations";
import { PDFDocument } from "pdf-lib";
import * as XLSX from "xlsx";
export async function GET(req: Request) {
  const s = new URL(req.url).searchParams,
    k = s.get("m") || "",
    format = s.get("format");
  const a = await getCurrentAdmin(true);
  if (
    !a ||
    !["accounts", "enquiries", "staff"].includes(k) ||
    !can(a, k) ||
    !can(a, k, "export") ||
    a.flags.includes("sensitive")
  )
    return new Response(null, { status: 403 });
  if (!(await limit("exports", a.id, 5, 60)))
    return new Response(null, { status: 429 });
  const rows = await records(k, (s.get("q") || "").slice(0, 100), 0, true);
  if (rows.length > 500)
    return new Response("Narrow the search to 500 rows or fewer", {
      status: 413,
    });
  const pdf = format === "pdf";
  const headers = {
    "Cache-Control": "private, no-store",
    "Content-Disposition":
      'attachment; filename="' + k + (pdf ? ".pdf" : ".xlsx") + '"',
    "Content-Type": pdf
      ? "application/pdf"
      : "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  };
  if (!pdf) {
    const book = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(book, XLSX.utils.json_to_sheet(rows), k);
    return new Response(
      XLSX.write(book, { type: "buffer", bookType: "xlsx" }),
      { headers },
    );
  }
  const doc = await PDFDocument.create();
  let page = doc.addPage(),
    y = 800;
  for (const row of rows) {
    for (const [key, x] of Object.entries(row)) {
      const value = x instanceof Date ? x.toISOString() : String(x ?? "");
      for (const line of (key + "  " + value)
        .replace(/[^ -~]/g, "?")
        .match(/.{1,84}/g) || []) {
        if (y < 40) {
          page = doc.addPage();
          y = 800;
        }
        page.drawText(line, { x: 32, y, size: 9 });
        y -= 13;
      }
    }
    y -= 20;
  }
  return new Response(new Uint8Array(await doc.save()), { headers });
}
