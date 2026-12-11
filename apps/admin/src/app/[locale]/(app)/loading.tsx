import { getTranslations } from "next-intl/server";
import { PageSkeleton } from "@src/components/shell/page-skeletons";

export default async function Loading() {
  const t = await getTranslations("common");
  return <PageSkeleton label={t("loading")} />;
}
