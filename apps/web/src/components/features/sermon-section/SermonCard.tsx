"use client";

import Image from "next/image";
import { useLocale, useTranslations } from "next-intl";
import {
  MotionScope,
  m,
  entranceProps,
  useReducedMotion,
} from "@src/components/ui/motion";
import { Calendar, User, PlayCircle } from "lucide-react";

import {
  Button,
  Card,
  CardContent,
  cn,
  MOTION_DURATIONS,
  Typography,
} from "@idcr/ui";
import { Link } from "@src/i18n/routing";
import { formatDate } from "@src/utils/formatDate";
import type { SermonView } from "@lib/content/types";

interface SermonCardProps {
  readonly sermon: SermonView;
  readonly index?: number;
}

export function SermonCard({ sermon, index = 0 }: SermonCardProps) {
  const locale = useLocale();
  const reduce = useReducedMotion();
  const t = useTranslations("Sermons");
  const formattedDate = formatDate(sermon.sermonDate, locale);

  return (
    <MotionScope>
      <m.div
        {...entranceProps(reduce, {
          transition: { duration: MOTION_DURATIONS.slow, delay: index * 0.1 },
        })}
      >
        <Link href={`/predicas/${sermon.slug}`}>
          <Card className="group flex flex-col h-full overflow-hidden rounded-2xl border border-border shadow-card hover:shadow-raised transition-all hover:-translate-y-1 cursor-pointer">
            <div className="relative h-48 overflow-hidden bg-muted">
              {sermon.featuredImage && (
                <Image
                  alt={sermon.featuredImage.title}
                  src={sermon.featuredImage.url}
                  width={780}
                  height={780}
                  className="h-full w-full object-cover transition-transform duration-(--duration-slower) group-hover:scale-105"
                />
              )}

              {/* Audio indicator badge */}
              {sermon.audio && (
                <div
                  className="absolute top-4 right-4"
                  aria-label="audio-indicator"
                >
                  <span
                    className={cn(
                      "flex items-center gap-1 bg-background/90 backdrop-blur",
                      "text-foreground text-xs font-bold px-2 py-1 rounded-full shadow-card",
                    )}
                  >
                    <PlayCircle className="w-3 h-3 text-primary" aria-hidden />
                  </span>
                </div>
              )}
            </div>

            <CardContent className="p-6 flex flex-col grow">
              <div className="flex items-center gap-4 text-xs text-muted-foreground mb-3">
                <span className="flex items-center gap-1">
                  <Calendar className="w-3 h-3" /> {formattedDate}
                </span>
                {sermon.preacher && (
                  <span className="flex items-center gap-1">
                    <User className="w-3 h-3" /> {sermon.preacher.name}
                  </span>
                )}
              </div>

              <Typography
                component="h3"
                variant="h3"
                className="font-serif text-xl font-bold mb-3 line-clamp-2 group-hover:text-primary transition-colors"
              >
                {sermon.title}
              </Typography>

              {sermon.thesis && (
                <Typography
                  component="p"
                  variant="body1"
                  className="text-muted-foreground text-sm mb-6 line-clamp-3 grow"
                >
                  {sermon.thesis}
                </Typography>
              )}

              {sermon.preacher && (
                <Button
                  variant="ghost"
                  className="w-full justify-between group-hover:bg-primary/5"
                >
                  {t("preached-by")} {sermon.preacher.name}
                </Button>
              )}
            </CardContent>
          </Card>
        </Link>
      </m.div>
    </MotionScope>
  );
}
