import { PageHeader } from "@idcr/ui";
import { getTranslations } from "next-intl/server";
import { SignOutButton } from "@src/components/shell/sign-out-button";

// Public church website — offered as somewhere useful to go for a visitor who
// was correctly refused admin access (signing out already returns them to
// /login, so a second "back to sign in" link is redundant). Falls back to the
// production site so an unset env var can never break the page.
const CHURCH_WEBSITE_URL =
  process.env.NEXT_PUBLIC_WEBSITE_URL ?? "https://www.idcredentor.org";

export default async function NoAccessPage() {
  const t = await getTranslations("auth.noAccess");

  return (
    <div className="flex min-h-screen flex-col items-center justify-center gap-6 p-8 text-center">
      <PageHeader
        title={t("title")}
        description={t("description")}
        align="center"
      />
      <div className="flex items-center gap-4">
        <a
          href={CHURCH_WEBSITE_URL}
          className="text-sm font-medium underline-offset-4 hover:underline"
        >
          {t("backToWebsite")}
        </a>
        <SignOutButton />
      </div>
    </div>
  );
}
