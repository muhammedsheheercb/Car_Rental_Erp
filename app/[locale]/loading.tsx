import { getTranslations } from "next-intl/server";
import { BrandedLoadingScreen } from "@/components/loading-ui";

export default async function LocaleLoading() {
  const t = await getTranslations("loading");
  return (
    <BrandedLoadingScreen title={t("title")} subtitle={t("subtitle")} tagline={t("tagline")} />
  );
}
