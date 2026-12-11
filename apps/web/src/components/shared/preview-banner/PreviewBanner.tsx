"use client";

import { useEffect, useRef } from "react";
import { usePathname } from "next/navigation";
import { useTranslations } from "next-intl";

export interface PreviewBannerProps {
  /**
   * True when the deployment always renders drafts (staging, PR preview, or local dev),
   * computed server-side via `isAlwaysDraftEnvironment()`. Hides the exit button because
   * clearing the Draft Mode cookie does not disable drafts in those environments.
   */
  readonly isAlwaysDraftEnv: boolean;
  /** Optional pathname override (primarily for tests); defaults to `usePathname()`. */
  readonly currentPathOverride?: string;
}

/**
 * Sticky high-contrast Draft Mode banner (built dormant in `ICR-201`; mounted in
 * `apps/web/src/app/[locale]/layout.tsx` by `ICR-205`).
 */
export function PreviewBanner({
  isAlwaysDraftEnv,
  currentPathOverride,
}: PreviewBannerProps) {
  const pathname = usePathname();
  const t = useTranslations("preview");
  const currentPath = currentPathOverride ?? pathname ?? "";
  const bannerRef = useRef<HTMLDivElement>(null);

  // Publish the banner's real height so the fixed Navbar can sit below it even when
  // the 44px touch target or text wrapping makes it taller than the 40px baseline.
  useEffect(() => {
    const banner = bannerRef.current;
    if (!banner) return;
    const root = document.documentElement;
    const publish = () =>
      root.style.setProperty(
        "--preview-banner-height",
        `${banner.offsetHeight}px`,
      );
    publish();
    const observer = new ResizeObserver(publish);
    observer.observe(banner);
    return () => {
      observer.disconnect();
      root.style.removeProperty("--preview-banner-height");
    };
  }, []);

  return (
    <div
      ref={bannerRef}
      role="region"
      aria-label={isAlwaysDraftEnv ? t("staging") : t("banner")}
      className="sticky top-0 z-banner bg-background shadow-card"
    >
      <div className="border-b border-warning-border bg-warning-bg px-4 py-2.5 text-sm text-warning-fg">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3">
          <p className="font-medium">
            {isAlwaysDraftEnv ? t("staging") : t("banner")}
          </p>

          {!isAlwaysDraftEnv && (
            <form method="POST" action="/api/preview/exit">
              <input type="hidden" name="path" value={currentPath} />
              <button
                type="submit"
                className="cursor-pointer rounded-md border border-warning-border bg-background/80 px-3 py-1 max-md:min-h-11 pointer-coarse:min-h-11 text-xs font-semibold text-warning-fg transition-colors hover:bg-background focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
              >
                {t("exit")}
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
