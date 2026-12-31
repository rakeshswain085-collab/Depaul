import { CardGridSkeleton, PanelSkeleton, TableSkeleton } from "@/components/accounting/AccountingSkeletons";

export default function AdminAccountingLoading() {
  return (
    <div className="mx-auto max-w-7xl space-y-6">
      <PanelSkeleton heightClass="h-24" />
      <CardGridSkeleton count={8} />
      <TableSkeleton rows={5} cols={6} />
    </div>
  );
}
