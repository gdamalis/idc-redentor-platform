import fs from "node:fs";
import path from "node:path";
import { render } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { JsonLd } from "./JsonLd";

const WEB_SRC_DIR = path.resolve(process.cwd(), "src");

function listSourceFiles(dir: string): string[] {
  const entries = fs.readdirSync(dir, { withFileTypes: true });
  const files: string[] = [];

  for (const entry of entries) {
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      files.push(...listSourceFiles(fullPath));
    } else if (
      /\.(ts|tsx|js|jsx)$/.test(entry.name) &&
      !/\.test\.(ts|tsx|js|jsx)$/.test(entry.name)
    ) {
      files.push(fullPath);
    }
  }

  return files;
}

describe("JsonLd", () => {
  it("escapes < (including </script> and <!--), U+2028, and U+2029 while remaining valid JSON", () => {
    const lineSeparator = String.fromCharCode(0x2028);
    const paragraphSeparator = String.fromCharCode(0x2029);
    const payload = {
      "@context": "https://schema.org",
      "@type": "BlogPosting",
      headline: `Alert </script><script>alert(1)</script> <!-- comment -->`,
      description: `Line1${lineSeparator}Line2${paragraphSeparator}Line3`,
    };

    const { container } = render(<JsonLd data={payload} />);
    const script = container.querySelector(
      'script[type="application/ld+json"]',
    );
    expect(script).not.toBeNull();

    const rawHtml = script?.innerHTML ?? "";
    expect(rawHtml).not.toContain("<");
    expect(rawHtml).not.toContain("</script>");
    expect(rawHtml).not.toContain("<!--");
    expect(rawHtml).not.toContain(lineSeparator);
    expect(rawHtml).not.toContain(paragraphSeparator);
    expect(rawHtml).toContain("\\u003c");
    expect(rawHtml).toContain("\\u2028");
    expect(rawHtml).toContain("\\u2029");

    const parsed = JSON.parse(rawHtml) as Record<string, unknown>;
    expect(parsed).toEqual(payload);
  });

  it("is the sole file in apps/web/src/ rendering application/ld+json script tags", () => {
    const expectedAllowedFile = path.join(
      WEB_SRC_DIR,
      "components/shared/json-ld/JsonLd.tsx",
    );
    const offenders = listSourceFiles(WEB_SRC_DIR).filter((filePath) => {
      if (filePath === expectedAllowedFile) {
        return false;
      }
      const source = fs.readFileSync(filePath, "utf8");
      return source.includes("application/ld+json");
    });

    expect(offenders).toEqual([]);
  });

  it("renders BreadcrumbList via buildBreadcrumbJsonLd and <JsonLd /> on all 7 active nested routes", () => {
    const nestedRoutePages = [
      "app/[locale]/community/page.tsx",
      "app/[locale]/come-meet-us/page.tsx",
      // app/[locale]/who-is-jesus/page.tsx intentionally returns notFound() until ICR-24 lands.
      "app/[locale]/blog/page.tsx",
      "app/[locale]/blog/[slug]/page.tsx",
      "app/[locale]/predicas/page.tsx",
      "app/[locale]/predicas/[slug]/page.tsx",
      "app/[locale]/[topic]/page.tsx",
    ];

    for (const relPath of nestedRoutePages) {
      const fullPath = path.join(WEB_SRC_DIR, relPath);
      const source = fs.readFileSync(fullPath, "utf8");
      expect(source, `${relPath} should call buildBreadcrumbJsonLd`).toContain(
        "buildBreadcrumbJsonLd",
      );
      expect(source, `${relPath} should render <JsonLd`).toContain("<JsonLd");
    }
  });
});
