import { getTranslations } from "next-intl/server";
import { FleetPageSkeleton } from "@/components/loading-ui";

export default async function FleetLoading() {
  const t = await getTranslations("loading");
  return <FleetPageSkeleton label={t("fleet")} />;
}
