import { getTranslations } from "next-intl/server";
import { DashboardSkeleton } from "@/components/loading-ui";

export default async function DashboardLoading() {
  const t = await getTranslations("loading");
  return <DashboardSkeleton label={t("dashboard")} />;
}
