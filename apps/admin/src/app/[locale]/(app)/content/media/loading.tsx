import { getTranslations } from "next-intl/server";
import { ListPageSkeleton } from "@src/components/shell/page-skeletons";

export default async function Loading() {
  const t = await getTranslations("common");
  return <ListPageSkeleton label={t("loading")} variant="grid" />;
}
