import { getTranslations } from "next-intl/server";
import { EditorPageSkeleton } from "@src/components/shell/page-skeletons";

export default async function Loading() {
  const t = await getTranslations("common");
  return <EditorPageSkeleton label={t("loading")} />;
}
