import { describe, it, expect, vi } from "vitest";
import { render, screen } from "@testing-library/react";

vi.mock("next-intl", () => ({
  useTranslations: () => (key: string) => key,
}));

import { PdfDownloadButton } from "./PdfDownloadButton";

const PDF_SUMMARY = {
  url: "https://example.public.blob.vercel-storage.com/sermon.pdf",
  title: "Resumen PDF",
  contentType: "application/pdf",
  fileName: "sermon.pdf",
  size: 2048,
};

describe("PdfDownloadButton", () => {
  it("applies pointer-aware >=44px mobile touch targets while centering link content", () => {
    render(<PdfDownloadButton pdfSummary={PDF_SUMMARY} />);

    const link = screen.getByRole("link", { name: "summary-pdf" });
    const classes = link.className.split(/\s+/);

    expect(link).toHaveAttribute("href", PDF_SUMMARY.url);
    expect(link).toHaveAttribute("download");
    expect(classes).toContain("inline-flex");
    expect(classes).toContain("items-center");
    expect(classes).toContain("max-md:min-h-11");
    expect(classes).toContain("pointer-coarse:min-h-11");
  });

  it("renders a custom label when provided", () => {
    render(
      <PdfDownloadButton pdfSummary={PDF_SUMMARY} label="Descargar guía" />,
    );

    expect(
      screen.getByRole("link", { name: "Descargar guía" }),
    ).toBeInTheDocument();
  });
});
