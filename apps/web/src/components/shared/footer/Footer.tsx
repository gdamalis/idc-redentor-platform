import { Typography } from "@src/components/ui/typography";
import { Link } from "@src/i18n/routing";
import type { FooterView } from "@lib/content/types";
import { useLocale, useTranslations } from "next-intl";
import Image from "next/image";
import { Mail, MapPin } from "lucide-react";

import { Container } from "@src/components/ui/container";
import SocialLinks from "../social-links/SocialLinks";
import packageJson from "../../../../package.json";

interface FooterProps {
  readonly content: FooterView;
}

export const Footer = ({ content }: FooterProps) => {
  const t = useTranslations();
  const locale = useLocale();

  const privacySlug = locale === "en-US" ? "/privacy" : "/privacidad";

  const quickLinks = [
    { href: "/", label: t("common.home") },
    { href: "/community", label: t("common.community") },
    { href: "/blog", label: t("common.blog") },
    { href: "/predicas", label: t("common.sermons") },
    { href: "/come-meet-us", label: t("common.join-us") },
    { href: privacySlug, label: t("footer.privacy-policy") },
  ];

  const locationContent = content.location ? (
    <>
      {content.location.addressLine1}
      <br />
      {content.location.neighborhood && content.location.neighborhood + ", "}
      {content.location.city}
      <br />
      {content.location.country}
    </>
  ) : null;

  return (
    <footer className="dark bg-background text-foreground border-t border-border pt-16 pb-8">
      <Container>
        <div className="grid grid-cols-1 md:grid-cols-4 gap-12 mb-12">
          {/* Brand */}
          <div className="space-y-4">
            <div className="flex items-center gap-3">
              {content.logo && (
                <Image
                  src={content.logo.url}
                  alt={content.logo.title}
                  width={192}
                  height={128}
                  className="h-16 w-auto"
                />
              )}
              <div className="flex flex-col">
                <span className="font-serif font-bold text-xl leading-none">
                  {t("navbar.church-name")}
                </span>
                <span className="font-sans text-sm font-medium tracking-widest uppercase text-muted-foreground">
                  {t("navbar.church-subtitle")}
                </span>
              </div>
            </div>
            <Typography
              component="p"
              variant="body1"
              className="text-muted-foreground text-sm leading-relaxed max-w-xs"
            >
              {content.shortDescription}
            </Typography>
          </div>

          {/* Quick Links */}
          <div>
            <h3 className="font-serif font-bold text-lg mb-6">
              {t("footer.explore")}
            </h3>
            <ul className="space-y-0 md:space-y-3">
              {quickLinks.map((item) => (
                <li key={item.href}>
                  <Link
                    href={item.href}
                    className="inline-flex items-center max-md:min-h-11 max-md:min-w-11 pointer-coarse:min-h-11 pointer-coarse:min-w-11 text-muted-foreground hover:text-primary transition-colors"
                  >
                    {item.label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>

          {/* Contact */}
          <div>
            <h3 className="font-serif font-bold text-lg mb-6">
              {t("footer.visit-us")}
            </h3>
            <ul className="space-y-1 md:space-y-4 text-muted-foreground">
              {content.location && (
                <li className="flex items-start gap-3">
                  <MapPin className="w-5 h-5 text-primary shrink-0 mt-0.5" />
                  {content.location.googleMapsUrl ? (
                    <a
                      href={content.location.googleMapsUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center max-md:min-h-11 pointer-coarse:min-h-11 hover:text-primary transition-colors"
                    >
                      <span>{locationContent}</span>
                    </a>
                  ) : (
                    <span>{locationContent}</span>
                  )}
                </li>
              )}
              <li className="flex items-center gap-3">
                <Mail className="w-5 h-5 text-primary shrink-0" />
                <a
                  href="mailto:info@idcredentor.org"
                  className="inline-flex items-center max-md:min-h-11 pointer-coarse:min-h-11 hover:text-primary transition-colors"
                >
                  info@idcredentor.org
                </a>
              </li>
            </ul>
          </div>

          {/* Social */}
          <div>
            <h3 className="font-serif font-bold text-lg mb-6">
              {t("footer.follow-us")}
            </h3>
            <SocialLinks links={content.socialLinks} variant="footer" />
          </div>
        </div>

        <div className="border-t border-border pt-8 text-center text-muted-foreground text-sm">
          <div className="flex flex-col md:flex-row justify-between items-center gap-2">
            <p>
              &copy; {new Date().getFullYear()} {t("footer.copyright")} | v
              {packageJson.version}
            </p>
            <p>{t("footer.poweredBy")}</p>
          </div>
        </div>
      </Container>
    </footer>
  );
};
