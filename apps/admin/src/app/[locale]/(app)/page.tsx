import { PageHeader } from "@idcr/ui";
import { getTranslations } from "next-intl/server";

export default async function DashboardPage() {
  const t = await getTranslations("dashboard");

  return <PageHeader title={t("title")} description={t("subtitle")} />;
}
