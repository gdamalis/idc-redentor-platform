"use client";

import { LOGO } from "@idcr/ui";
import { useLocale, useTranslations } from "next-intl";
import Image from "next/image";
import Link from "next/link";
import { useEffect } from "react";

interface ErrorPageProps {
  readonly error: Error & { digest?: string };
  readonly reset: () => void;
}

export default function ErrorPage({ error, reset }: ErrorPageProps) {
  const locale = useLocale();
  const t = useTranslations("error");

  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <div className="min-h-screen flex flex-col items-center justify-center text-center px-4 bg-background text-foreground">
      <div className="max-w-lg w-full p-8 rounded-xl border border-border bg-card text-card-foreground shadow-overlay">
        <div className="flex justify-center mb-8">
          {/* Light Mode Logo */}
          <Image
            src={LOGO.default100}
            className="block h-24 w-24 dark:hidden"
            width={96}
            height={96}
            alt="Redentor church logo"
            priority
          />
          {/* Dark Mode Logo */}
          <Image
            src={LOGO.light100}
            className="hidden h-24 w-24 dark:block"
            width={96}
            height={96}
            alt="Redentor church logo"
            priority
          />
        </div>
        <h1 className="font-serif text-4xl font-bold mb-4 text-card-foreground">
          {t("title")}
        </h1>
        <p className="mb-8 text-lg text-muted-foreground">{t("description")}</p>
        <div className="flex flex-col sm:flex-row gap-4 justify-center">
          <button
            type="button"
            onClick={reset}
            className="inline-flex items-center justify-center rounded-md bg-primary px-5 py-2.5 max-md:min-h-11 pointer-coarse:min-h-11 text-sm font-semibold text-primary-foreground hover:bg-primary/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring cursor-pointer"
          >
            {t("tryAgain")}
          </button>
          <Link
            href={`/${locale}`}
            className="inline-flex items-center justify-center rounded-md border border-border bg-background px-5 py-2.5 max-md:min-h-11 pointer-coarse:min-h-11 text-sm font-semibold text-foreground hover:bg-accent hover:text-accent-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            {t("backToHome")}
          </Link>
        </div>
      </div>
    </div>
  );
}
