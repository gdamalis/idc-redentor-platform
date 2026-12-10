import { cn } from "@idcr/ui";
import { Facebook, Instagram, Youtube } from "lucide-react";
import type { ComponentType } from "react";

const SOCIAL_ICONS: Readonly<
  Record<string, ComponentType<{ className?: string }>>
> = {
  facebook: Facebook,
  instagram: Instagram,
  youtube: Youtube,
};

export interface SocialLinksProps {
  readonly className?: string;
  readonly links: { url: string; platform: string }[];
  readonly variant?: "default" | "footer";
  readonly iconClassName?: string;
  readonly linkClassName?: string;
}

export default function SocialLinks({
  className,
  links,
  variant = "default",
  iconClassName,
  linkClassName,
}: SocialLinksProps) {
  const defaultLinkStyles =
    variant === "footer"
      ? "inline-flex items-center justify-center bg-secondary text-secondary-foreground p-3 max-md:min-h-11 max-md:min-w-11 pointer-coarse:min-h-11 pointer-coarse:min-w-11 rounded-full hover:bg-primary hover:text-primary-foreground transition-all hover:-translate-y-1"
      : "inline-flex items-center justify-center max-md:min-h-11 max-md:min-w-11 pointer-coarse:min-h-11 pointer-coarse:min-w-11 text-muted-foreground hover:text-foreground transition-colors";

  const defaultIconStyles = variant === "footer" ? "w-5 h-5" : "h-6 w-6";

  return (
    <div className={cn("flex gap-4", className)}>
      {links.map((item) => {
        const Icon = SOCIAL_ICONS[item.platform.toLowerCase()];

        if (!Icon) return null;

        return (
          <a
            key={item.platform}
            href={item.url}
            target="_blank"
            rel="noopener noreferrer"
            className={linkClassName ?? defaultLinkStyles}
          >
            <span className="sr-only">{item.platform}</span>
            <Icon
              className={iconClassName ?? defaultIconStyles}
              aria-hidden="true"
            />
          </a>
        );
      })}
    </div>
  );
}
