import { getTranslations } from "next-intl/server";
import { DataTablePageSkeleton } from "@/components/loading-ui";

export default async function CustomersLoading() {
  const t = await getTranslations("loading");
  return (
    <DataTablePageSkeleton
      label={t("customers")}
      showKpis={false}
      filterInputs={1}
      statusPills={4}
      actionButtons={3}
      columns={4}
      rows={6}
    />
  );
}
