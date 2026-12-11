"use client";

import { cn, Typography, Container } from "@idcr/ui";
import { useTranslations } from "next-intl";
import {
  MotionScope,
  m,
  entranceProps,
  useReducedMotion,
} from "@src/components/ui/motion";

export interface HeaderProps {
  readonly titlePath: string;
  readonly description?: string;
  readonly subtitle?: string;
  readonly className?: string;
  readonly variant?: "image" | "gradient";
}

export const Header = ({
  titlePath,
  description,
  subtitle,
  className,
  variant = "image",
}: HeaderProps) => {
  const t = useTranslations();
  const reduce = useReducedMotion();

  if (variant === "gradient") {
    return (
      <MotionScope>
        <section className="relative pt-32 pb-20 bg-muted/30 overflow-hidden">
          <Container className="relative z-raised">
            <div className="max-w-3xl mx-auto text-center space-y-6">
              <m.h1
                {...entranceProps(reduce, { trigger: "mount" })}
                className="font-serif text-5xl md:text-6xl font-bold leading-tight text-foreground"
              >
                {t.rich(titlePath, {
                  highlight: (text) => (
                    <span className="text-primary">{text}</span>
                  ),
                })}
              </m.h1>
              {subtitle && (
                <m.p
                  {...entranceProps(reduce, {
                    trigger: "mount",
                    transition: { delay: 0.1 },
                  })}
                  className="text-xl text-foreground/80 dark:text-muted-foreground leading-relaxed"
                >
                  {subtitle}
                </m.p>
              )}
            </div>
          </Container>

          {/* Decorative background elements */}
          <div className="absolute top-0 left-0 w-full h-full overflow-hidden z-base pointer-events-none opacity-30">
            <div className="absolute top-[-10%] right-[-5%] w-[500px] h-[500px] bg-primary/20 rounded-full blur-[100px]" />
            <div className="absolute bottom-[-10%] left-[-5%] w-[500px] h-[500px] bg-secondary/30 rounded-full blur-[100px]" />
          </div>
        </section>
      </MotionScope>
    );
  }

  return (
    <div
      className={cn(
        "bg-background/70 bg-cover bg-center py-24 bg-blend-overlay sm:py-48",
        className,
      )}
    >
      <Container className="px-6 lg:px-8">
        <div className="mx-auto max-w-2xl lg:mx-0">
          <Typography
            component="h1"
            variant="h1"
            className="inline-block text-4xl/normal font-bold text-foreground sm:text-6xl"
          >
            {t.rich(titlePath, {
              highlight: (text) => (
                <span className="animate-highlight bg-gradient-to-r from-secondary to-secondary bg-[length:0%_100%] bg-left-bottom bg-no-repeat px-2 text-secondary-foreground [animation-delay:1s]">
                  {text}
                </span>
              ),
            })}
          </Typography>
          {description && (
            <Typography
              component="p"
              variant="body1"
              className="mt-6 text-lg leading-8 text-muted-foreground"
            >
              {description}
            </Typography>
          )}
        </div>
      </Container>
    </div>
  );
};
