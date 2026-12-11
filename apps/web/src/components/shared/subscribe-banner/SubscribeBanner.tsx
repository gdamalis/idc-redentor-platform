"use client";

import { Button, Input } from "@idcr/ui";
import { Mail } from "lucide-react";
import { Container } from "@src/components/ui/container";
import { LoadingSpinner } from "@src/components/ui/loading-spinner";
import { subscribe, type SubscribeState } from "@src/service/subscribe";
import { useLocale, useTranslations } from "next-intl";
import { trackEvent } from "@src/lib/analytics";
import { useActionState } from "react";

import type { SingleEmailFormView } from "@lib/content/types";

interface SubscribeBannerProps {
  readonly content: Pick<
    SingleEmailFormView,
    | "title"
    | "shortDescription"
    | "inputPlaceholder"
    | "ctaText"
    | "successMessage"
  >;
}

export const SubscribeBanner = ({ content }: SubscribeBannerProps) => {
  const t = useTranslations();
  const locale = useLocale();
  const [state, formAction, isPending] = useActionState<
    SubscribeState,
    FormData
  >(async (_currentState, formData) => {
    const email = formData.get("email") as string;
    const data = await subscribe(email, locale);

    if (data.success) {
      trackEvent("newsletter_subscribe", {
        subscribe_location: "banner",
        page_path: window.location.pathname,
      });
    }

    return data;
  }, null);

  return (
    <section className="border-t border-border bg-muted/60 dark:bg-card px-4 py-6 md:py-8">
      <Container className="flex flex-col items-center justify-between gap-6 md:flex-row">
        {/* Icon + Text */}
        <div className="flex items-center gap-4">
          <div className="hidden shrink-0 rounded-full bg-primary/10 p-3 text-primary md:block">
            <Mail className="h-6 w-6" aria-hidden="true" />
          </div>
          <div className="text-center md:text-left">
            <h3 className="font-serif text-lg font-bold text-foreground">
              {content.title}
            </h3>
            <p className="text-sm text-foreground/80 dark:text-muted-foreground">
              {content.shortDescription}
            </p>
          </div>
        </div>

        {/* Form */}
        <form
          action={formAction}
          className="flex w-full items-center gap-2 md:w-auto"
        >
          <label htmlFor="subscribe-email" className="sr-only">
            {content.inputPlaceholder}
          </label>
          <Input
            id="subscribe-email"
            name="email"
            type="email"
            required
            placeholder={content.inputPlaceholder}
            autoComplete="email"
            className="min-w-0 flex-1 md:w-64"
          />
          <Button type="submit" disabled={isPending} className="shrink-0">
            {isPending ? <LoadingSpinner size="sm" /> : content.ctaText}
          </Button>
        </form>
      </Container>

      {/* Feedback */}
      {state?.success && (
        <p className="mt-3 text-center text-sm text-success-fg">
          {content.successMessage}
        </p>
      )}
      {!state?.success && state?.messageKey && (
        <p className="mt-3 text-center text-sm text-destructive-text">
          {t(state.messageKey)}
        </p>
      )}
    </section>
  );
};
