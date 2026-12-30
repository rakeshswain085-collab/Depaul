import "server-only";

import { PDFDocument, StandardFonts, rgb } from "pdf-lib";
import * as XLSX from "xlsx";

export type ReportColumn = { key: string; label: string };

export function toCsvBuffer(columns: ReportColumn[], rows: Record<string, unknown>[]): Buffer {
  const esc = (v: unknown) => {
    const s = String(v ?? "");
    return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const header = columns.map((c) => esc(c.label)).join(",");
  const lines = rows.map((r) => columns.map((c) => esc(r[c.key])).join(","));
  return Buffer.from([header, ...lines].join("\r\n"), "utf8");
}

export function toExcelBuffer(
  title: string,
  columns: ReportColumn[],
  rows: Record<string, unknown>[],
  meta: { schoolName: string; dateRange: string; financialYear: string; generatedAt: string },
): Buffer {
  const aoa: unknown[][] = [
    [meta.schoolName],
    [title],
    [`Date Range: ${meta.dateRange}`, `Financial Year: ${meta.financialYear}`, `Generated: ${meta.generatedAt}`],
    [],
    columns.map((c) => c.label),
    ...rows.map((r) => columns.map((c) => r[c.key] ?? "")),
  ];
  const wb = XLSX.utils.book_new();
  const ws = XLSX.utils.aoa_to_sheet(aoa);
  ws["!cols"] = columns.map((c) => ({ wch: Math.max(14, c.label.length + 4) }));
  XLSX.utils.book_append_sheet(wb, ws, title.slice(0, 31));
  return Buffer.from(XLSX.write(wb, { type: "buffer", bookType: "xlsx" }));
}

export async function toPdfBuffer(
  title: string,
  columns: ReportColumn[],
  rows: Record<string, unknown>[],
  meta: { schoolName: string; dateRange: string; financialYear: string; generatedAt: string },
): Promise<Buffer> {
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);

  const pageWidth = 841.89; // A4 landscape
  const pageHeight = 595.28;
  const margin = 36;
  const usableWidth = pageWidth - margin * 2;
  const colWidth = usableWidth / Math.max(1, columns.length);

  let page = doc.addPage([pageWidth, pageHeight]);
  let y = pageHeight - margin;

  const drawHeader = () => {
    page.drawText(meta.schoolName, {
      x: margin,
      y,
      size: 14,
      font: bold,
      color: rgb(0.06, 0.09, 0.16),
    });
    y -= 18;
    page.drawText(title, {
      x: margin,
      y,
      size: 11,
      font: bold,
      color: rgb(0.12, 0.25, 0.45),
    });
    y -= 14;
    page.drawText(
      `Period: ${meta.dateRange}   |   FY: ${meta.financialYear}   |   Generated: ${meta.generatedAt}`,
      { x: margin, y, size: 8, font, color: rgb(0.35, 0.4, 0.48) },
    );
    y -= 18;
    page.drawRectangle({
      x: margin,
      y: y - 4,
      width: usableWidth,
      height: 18,
      color: rgb(0.08, 0.12, 0.2),
    });
    columns.forEach((c, i) => {
      page.drawText(c.label.slice(0, 22), {
        x: margin + i * colWidth + 4,
        y: y + 1,
        size: 7.5,
        font: bold,
        color: rgb(1, 1, 1),
      });
    });
    y -= 18;
  };

  drawHeader();

  if (rows.length === 0) {
    page.drawText("No authorized records found for the selected filter criteria.", {
      x: margin + 4,
      y,
      size: 9,
      font,
      color: rgb(0.4, 0.45, 0.52),
    });
  } else {
    for (let rIdx = 0; rIdx < rows.length; rIdx += 1) {
      if (y < margin + 28) {
        page = doc.addPage([pageWidth, pageHeight]);
        y = pageHeight - margin;
        drawHeader();
      }
      if (rIdx % 2 === 1) {
        page.drawRectangle({
          x: margin,
          y: y - 3,
          width: usableWidth,
          height: 14,
          color: rgb(0.95, 0.96, 0.98),
        });
      }
      const row = rows[rIdx];
      columns.forEach((c, i) => {
        const text = String(row[c.key] ?? "").replace(/₹/g, "INR ").slice(0, 26);
        page.drawText(text, {
          x: margin + i * colWidth + 4,
          y: y + 1,
          size: 7,
          font,
          color: rgb(0.1, 0.14, 0.2),
        });
      });
      y -= 14;
    }
  }

  const pdfBytes = await doc.save();
  return Buffer.from(pdfBytes);
}
