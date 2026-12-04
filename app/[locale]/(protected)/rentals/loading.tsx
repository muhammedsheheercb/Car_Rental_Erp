import { getTranslations } from "next-intl/server";
import { RentalsPageSkeleton } from "@/components/loading-ui";

export default async function RentalsLoading() {
  const t = await getTranslations("loading");
  return <RentalsPageSkeleton label={t("rentals")} />;
}
