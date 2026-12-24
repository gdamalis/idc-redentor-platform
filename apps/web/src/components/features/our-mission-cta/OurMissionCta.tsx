"use client";

import { ourMissionCtaPreset, renderRichText } from "@lib/content/rich-text";
import type { SectionView } from "@lib/content/types";
import { Link } from "@src/i18n/routing";
import Image from "next/image";
import {
  MotionScope,
  m,
  entranceVariants,
  useReducedMotion,
} from "@src/components/ui/motion";
import { Button } from "@idcr/ui";
import { useTranslations } from "next-intl";
import { trackEvent } from "@src/lib/analytics";

interface OurMissionCtaProps {
  readonly content: SectionView;
}

export const OurMissionCta = ({ content }: OurMissionCtaProps) => {
  const t = useTranslations("OurMissionCta");
  const reduce = useReducedMotion();
  const { container: stagger, item: fadeInUp } = entranceVariants(reduce, {
    staggerChildren: 0.1,
  });
  const bodyText = content.body
    ? renderRichText(content.body, ourMissionCtaPreset)
    : null;

  return (
    <MotionScope>
      {/* pt-28 (7rem) clears the fixed navbar (104px on mobile). The sticky preview banner already
          occupies flow space above the hero and the navbar is offset below it, so no banner term. */}
      <section className="relative min-h-screen flex items-center justify-center overflow-hidden pt-28 pb-16">
        {/* Background Image with Parallax-like effect */}
        <div className="absolute inset-0 z-base">
          {content.image && (
            <Image
              src={content.image.url}
              alt={content.image.title}
              fill
              className="object-cover"
              priority
            />
          )}
          {/* ds-allow: media-overlay — dark gradient scrim for hero text legibility over photography */}
          <div className="absolute inset-0 bg-gradient-to-b from-black/60 via-black/40 to-background" />
        </div>

        {/* ds-allow: media-overlay — white hero text over dark-scrimmed photography */}
        <div className="relative z-raised px-4 text-center text-white max-w-4xl mx-auto">
          <m.div
            initial="initial"
            animate="animate"
            variants={stagger}
            className="space-y-6"
          >
            <m.span
              variants={fadeInUp}
              className="inline-block py-1 px-3 rounded-full bg-primary/90 text-primary-foreground backdrop-blur-sm text-sm font-medium tracking-wide uppercase mb-4"
            >
              {t("welcome-home")}
            </m.span>

            <m.h1
              variants={fadeInUp}
              className="font-serif text-5xl md:text-7xl font-bold leading-tight"
            >
              <span>{content.headline}</span>
              <br />
              <span className="italic">{content.subHeadline}</span>
            </m.h1>

            {bodyText && (
              <m.div
                variants={fadeInUp}
                // ds-allow: media-overlay — translucent dark scrim card over hero photography
                className="max-w-3xl mx-auto backdrop-blur-sm bg-black/60 p-6 rounded-2xl border border-white/10"
              >
                {bodyText}
              </m.div>
            )}

            <m.div
              variants={fadeInUp}
              className="flex flex-col sm:flex-row items-center justify-center gap-4 pt-8"
            >
              <Link
                href="/come-meet-us"
                onClick={() =>
                  trackEvent("join_us_click", {
                    click_location: "hero_cta",
                    page_path: window.location.pathname,
                  })
                }
              >
                <Button
                  size="lg"
                  className="rounded-full px-8 text-lg h-14 bg-primary hover:bg-primary/90"
                >
                  {t("join-us-sunday")}
                </Button>
              </Link>
              {content.targetPage?.slug && content.ctaText && (
                <Link href={`/${content.targetPage.slug}`}>
                  <Button
                    size="lg"
                    // ds-allow: media-overlay — dark translucent hero CTA button over photography
                    className="rounded-full px-8 text-lg h-14 bg-black/80 hover:bg-black/90 text-white border-white/20 backdrop-blur-sm [text-shadow:_0_2px_8px_rgb(0_0_0_/_60%)]"
                  >
                    {content.ctaText}
                  </Button>
                </Link>
              )}
            </m.div>
          </m.div>
        </div>
      </section>
    </MotionScope>
  );
};
