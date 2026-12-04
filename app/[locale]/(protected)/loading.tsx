import { getTranslations } from "next-intl/server";
import { DataTablePageSkeleton } from "@/components/loading-ui";

export default async function ProtectedLoading() {
  const t = await getTranslations("loading");
  return <DataTablePageSkeleton label={t("workspace")} />;
}
