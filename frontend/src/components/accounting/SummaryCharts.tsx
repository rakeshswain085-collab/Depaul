"use client";

import { formatINR } from "@/lib/accounting/types";

export function BarComparisonChart({
  title,
  subtitle,
  data,
  labelKey,
  seriesA,
  seriesB,
}: {
  title: string;
  subtitle?: string;
  data: Record<string, string | number>[];
  labelKey: string;
  seriesA: { key: string; label: string; color: string };
  seriesB?: { key: string; label: string; color: string };
}) {
  const maxVal = Math.max(
    1,
    ...data.flatMap((d) => [
      Number(d[seriesA.key] ?? 0),
      seriesB ? Number(d[seriesB.key] ?? 0) : 0,
    ]),
  );

  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="text-sm font-bold text-slate-900 dark:text-white">{title}</h3>
          {subtitle && <p className="text-xs text-slate-500 dark:text-slate-400">{subtitle}</p>}
        </div>
        <div className="flex items-center gap-3 text-[11px] font-medium">
          <span className="flex items-center gap-1.5 text-slate-600 dark:text-slate-300">
            <span className="h-2.5 w-2.5 rounded-sm" style={{ backgroundColor: seriesA.color }} />
            {seriesA.label}
          </span>
          {seriesB && (
            <span className="flex items-center gap-1.5 text-slate-600 dark:text-slate-300">
              <span className="h-2.5 w-2.5 rounded-sm" style={{ backgroundColor: seriesB.color }} />
              {seriesB.label}
            </span>
          )}
        </div>
      </div>

      {data.length === 0 ? (
        <div className="mt-6 flex h-44 items-center justify-center rounded-xl border border-dashed border-slate-200 text-xs text-slate-400 dark:border-slate-700">
          No synchronized financial records yet for this period.
        </div>
      ) : (
        <div className="mt-5 flex h-48 items-end gap-2 overflow-x-auto pb-2">
          {data.slice(-14).map((d, idx) => {
            const a = Number(d[seriesA.key] ?? 0);
            const b = seriesB ? Number(d[seriesB.key] ?? 0) : 0;
            const ha = Math.max(a > 0 ? 4 : 0, (a / maxVal) * 140);
            const hb = Math.max(b > 0 ? 4 : 0, (b / maxVal) * 140);
            return (
              <div key={idx} className="group flex min-w-[36px] flex-1 flex-col items-center gap-1.5">
                <div className="flex h-36 items-end gap-1">
                  <div
                    title={`${seriesA.label}: ${formatINR(a)}`}
                    className="w-3 rounded-t transition-all group-hover:opacity-80 sm:w-4"
                    style={{ height: `${ha}px`, backgroundColor: seriesA.color }}
                  />
                  {seriesB && (
                    <div
                      title={`${seriesB.label}: ${formatINR(b)}`}
                      className="w-3 rounded-t transition-all group-hover:opacity-80 sm:w-4"
                      style={{ height: `${hb}px`, backgroundColor: seriesB.color }}
                    />
                  )}
                </div>
                <span className="max-w-[48px] truncate text-[10px] text-slate-500 dark:text-slate-400">
                  {String(d[labelKey] ?? "").slice(-5)}
                </span>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

export function DistributionListChart({
  title,
  items,
}: {
  title: string;
  items: { label: string; value: number; meta?: string; color?: string }[];
}) {
  const total = Math.max(1, items.reduce((sum, i) => sum + i.value, 0));
  const palette = ["#0f766e", "#f59e0b", "#2563eb", "#7c3aed", "#db2777", "#64748b"];

  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
      <h3 className="text-sm font-bold text-slate-900 dark:text-white">{title}</h3>
      {items.length === 0 ? (
        <div className="mt-4 flex h-36 items-center justify-center rounded-xl border border-dashed border-slate-200 text-xs text-slate-400 dark:border-slate-700">
          No data available yet.
        </div>
      ) : (
        <div className="mt-4 space-y-3">
          {items.slice(0, 6).map((item, idx) => {
            const pct = Math.round((item.value / total) * 100);
            const color = item.color ?? palette[idx % palette.length];
            return (
              <div key={item.label}>
                <div className="flex items-center justify-between text-xs">
                  <span className="font-medium text-slate-700 dark:text-slate-200">{item.label}</span>
                  <span className="font-semibold text-slate-900 dark:text-white">
                    {formatINR(item.value)} <span className="text-[11px] font-normal text-slate-400">({pct}%)</span>
                  </span>
                </div>
                <div className="mt-1 h-2 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                  <div
                    className="h-full rounded-full transition-all"
                    style={{ width: `${pct}%`, backgroundColor: color }}
                  />
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
