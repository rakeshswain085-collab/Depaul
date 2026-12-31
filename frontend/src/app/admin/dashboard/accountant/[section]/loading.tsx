import { PanelSkeleton, TableSkeleton } from "@/components/accounting/AccountingSkeletons";

export default function AccountantSectionLoading() {
  return (
    <div className="mx-auto max-w-7xl space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3 animate-pulse">
        <div className="space-y-2">
          <div className="h-6 w-56 rounded bg-slate-200 dark:bg-slate-700" />
          <div className="h-3 w-80 rounded bg-slate-100 dark:bg-slate-800" />
        </div>
        <div className="flex gap-2">
          <div className="h-8 w-24 rounded-lg bg-slate-200 dark:bg-slate-800" />
          <div className="h-8 w-24 rounded-lg bg-slate-200 dark:bg-slate-800" />
        </div>
      </div>
      <PanelSkeleton heightClass="h-24" />
      <TableSkeleton rows={7} cols={6} />
    </div>
  );
}
