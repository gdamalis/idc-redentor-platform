import { describe, it, expect, vi } from "vitest";
import { render, screen } from "@testing-library/react";

vi.mock("next-intl", () => ({
  useTranslations: () => (key: string) => key,
  useLocale: () => "es-AR",
}));

vi.mock("@src/service/subscribe", () => ({
  subscribe: vi.fn(),
}));

vi.mock("@src/lib/analytics", () => ({
  trackEvent: vi.fn(),
}));

import { SubscribeBanner } from "./SubscribeBanner";

describe("SubscribeBanner", () => {
  it("uses text-foreground/80 in light mode and dark:text-muted-foreground in dark mode for the subtitle over bg-muted/60", () => {
    render(
      <SubscribeBanner
        content={{
          title: "Suscribite",
          shortDescription: "Recibí las novedades de la iglesia cada semana.",
          inputPlaceholder: "Tu correo",
          ctaText: "Suscribirme",
          successMessage: "¡Gracias!",
        }}
      />,
    );

    const subtitle = screen.getByText(
      "Recibí las novedades de la iglesia cada semana.",
    );
    const classes = subtitle.className.split(/\s+/);

    expect(classes).toContain("text-foreground/80");
    expect(classes).toContain("dark:text-muted-foreground");
    expect(classes).not.toContain("text-muted-foreground");
  });
});
