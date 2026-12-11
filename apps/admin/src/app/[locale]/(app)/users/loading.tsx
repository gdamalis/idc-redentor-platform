import { getTranslations } from "next-intl/server";
import { TablePageSkeleton } from "@src/components/shell/page-skeletons";

export default async function Loading() {
  const t = await getTranslations("common");
  return <TablePageSkeleton label={t("loading")} />;
}
