import { getTranslations } from "next-intl/server";
import { DataTablePageSkeleton } from "@/components/loading-ui";

export default async function LedgerLoading() {
  const t = await getTranslations("loading");
  return (
    <DataTablePageSkeleton
      label={t("ledger")}
      showKpis={false}
      filterInputs={2}
      statusPills={0}
      actionButtons={2}
      columns={5}
      rows={6}
    />
  );
}
