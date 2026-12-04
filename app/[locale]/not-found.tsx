import { getLocale, getTranslations } from "next-intl/server";
import { NotFoundView } from "@/components/not-found-view";

export default async function NotFound() {
  const [locale, t] = await Promise.all([getLocale(), getTranslations("notFoundPage")]);

  return (
    <NotFoundView
      locale={locale}
      badge={t("badge")}
      title={t("title")}
      description={t("description")}
      backToDashboardLabel={t("backToDashboard")}
      goBackLabel={t("goBack")}
      tagline={t("tagline")}
      showLanguageSwitcher
    />
  );
}
