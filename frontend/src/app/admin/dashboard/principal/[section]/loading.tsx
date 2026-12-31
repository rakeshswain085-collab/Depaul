import { PanelSkeleton, TableSkeleton } from "@/components/accounting/AccountingSkeletons";

export default function PrincipalSectionLoading() {
  return (
    <div className="mx-auto max-w-7xl space-y-5">
      <div className="space-y-2 animate-pulse">
        <div className="h-6 w-52 rounded bg-slate-200 dark:bg-slate-700" />
        <div className="h-3 w-72 rounded bg-slate-100 dark:bg-slate-800" />
      </div>
      <PanelSkeleton heightClass="h-24" />
      <TableSkeleton rows={6} cols={6} />
    </div>
  );
}
