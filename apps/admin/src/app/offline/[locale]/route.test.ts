import { NextRequest } from "next/server";
import { describe, expect, it } from "vitest";
import esMessages from "../../../../messages/es-AR.json";
import enMessages from "../../../../messages/en-US.json";
import { dynamic, dynamicParams, generateStaticParams, GET } from "./route";

describe("GET /offline/[locale]", () => {
  it("exports static prerendering flags and both locale params", () => {
    expect(dynamic).toBe("force-static");
    expect(dynamicParams).toBe(false);
    expect(generateStaticParams()).toEqual([
      { locale: "es-AR" },
      { locale: "en-US" },
    ]);
  });

  it("serves localized es-AR offline HTML with text/html content type", async () => {
    const response = await GET(
      new NextRequest("http://localhost:3000/offline/es-AR"),
      {
        params: Promise.resolve({ locale: "es-AR" }),
      },
    );

    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toBe(
      "text/html; charset=utf-8",
    );
    const body = await response.text();
    expect(body).toContain('lang="es-AR"');
    expect(body).toContain(esMessages.offline.heading);
    expect(body).toContain(esMessages.offline.retry);
  });

  it("serves localized en-US offline HTML with text/html content type", async () => {
    const response = await GET(
      new NextRequest("http://localhost:3000/offline/en-US"),
      {
        params: Promise.resolve({ locale: "en-US" }),
      },
    );

    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toBe(
      "text/html; charset=utf-8",
    );
    const body = await response.text();
    expect(body).toContain('lang="en-US"');
    expect(body).toContain(enMessages.offline.heading);
    expect(body).toContain(enMessages.offline.retry);
  });

  it("returns 404 for an unknown locale", async () => {
    const response = await GET(
      new NextRequest("http://localhost:3000/offline/fr-FR"),
      {
        params: Promise.resolve({ locale: "fr-FR" }),
      },
    );

    expect(response.status).toBe(404);
  });
});
