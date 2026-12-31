"use client";

export function TableSkeleton({
  rows = 6,
  cols = 6,
}: {
  rows?: number;
  cols?: number;
}) {
  return (
    <div className="animate-pulse overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900">
      <div className="flex items-center justify-between border-b border-slate-100 bg-slate-50 px-4 py-3 dark:border-slate-800 dark:bg-slate-950/60">
        {Array.from({ length: cols }).map((_, i) => (
          <div
            key={i}
            className="h-3 rounded bg-slate-200 dark:bg-slate-700"
            style={{ width: `${Math.max(8, 14 - (i % 3) * 2)}%` }}
          />
        ))}
      </div>
      <div className="divide-y divide-slate-100 dark:divide-slate-800">
        {Array.from({ length: rows }).map((_, r) => (
          <div key={r} className="flex items-center justify-between gap-4 px-4 py-3.5">
            {Array.from({ length: cols }).map((_, c) => (
              <div
                key={c}
                className="h-3.5 rounded bg-slate-100 dark:bg-slate-800"
                style={{ width: `${c === 0 ? 18 : 11 + ((r + c) % 4) * 2}%` }}
              />
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}

export function CardGridSkeleton({ count = 4 }: { count?: number }) {
  return (
    <div className="grid animate-pulse grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
      {Array.from({ length: count }).map((_, i) => (
        <div
          key={i}
          className="rounded-2xl border border-slate-200 border-l-4 border-l-slate-300 bg-white p-4 shadow-sm dark:border-slate-800 dark:border-l-slate-700 dark:bg-slate-900"
        >
          <div className="h-2.5 w-2/3 rounded bg-slate-200 dark:bg-slate-700" />
          <div className="mt-3 h-5 w-1/2 rounded bg-slate-100 dark:bg-slate-800" />
        </div>
      ))}
    </div>
  );
}

export function PanelSkeleton({ heightClass = "h-48" }: { heightClass?: string }) {
  return (
    <div
      className={`animate-pulse rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900 ${heightClass}`}
    >
      <div className="h-4 w-44 rounded bg-slate-200 dark:bg-slate-700" />
      <div className="mt-3 h-3 w-72 rounded bg-slate-100 dark:bg-slate-800" />
      <div className="mt-5 h-3 w-full rounded bg-slate-100 dark:bg-slate-800" />
      <div className="mt-2.5 h-3 w-5/6 rounded bg-slate-100 dark:bg-slate-800" />
    </div>
  );
}
