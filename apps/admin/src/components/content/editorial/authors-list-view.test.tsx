import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import type { ReactNode } from "react";
import { loadMessages } from "@src/i18n/load-messages";
import { AuthorsListView, type AuthorListRow } from "./authors-list-view";

const esMessages = loadMessages("es-AR");
const originalImage = globalThis.Image;

function installImageStub() {
  globalThis.Image = function MockImage() {
    let currentSrc = "";
    const instance = {
      complete: false,
      naturalWidth: 0,
      crossOrigin: null as string | null,
      referrerPolicy: "",
      addEventListener() {},
      removeEventListener() {},
      get src() {
        return currentSrc;
      },
      set src(value: string) {
        currentSrc = value;
        instance.complete = true;
        instance.naturalWidth = value ? 100 : 0;
      },
    };
    return instance;
  } as unknown as typeof Image;
}

vi.mock("next-intl/server", () => ({
  getTranslations: async (ns: string) => {
    const root = (esMessages as Record<string, unknown>)[ns] as Record<
      string,
      unknown
    >;
    return (key: string, params?: Record<string, unknown>) => {
      const val = key.split(".").reduce<unknown>((acc, part) => {
        if (acc && typeof acc === "object") {
          return (acc as Record<string, unknown>)[part];
        }
        return undefined;
      }, root);
      if (typeof val !== "string") return key;
      if (!params) return val;
      return Object.entries(params).reduce(
        (str, [k, v]) => str.replaceAll(`{${k}}`, String(v)),
        val,
      );
    };
  },
}));

vi.mock("@src/i18n/routing", () => ({
  Link: ({
    href,
    children,
    ...rest
  }: {
    href: string;
    children: ReactNode;
  }) => (
    <a href={href} {...rest}>
      {children}
    </a>
  ),
}));

describe("AuthorsListView (C3)", () => {
  beforeEach(() => {
    installImageStub();
  });

  afterEach(() => {
    globalThis.Image = originalImage;
  });

  const sampleRows: AuthorListRow[] = [
    {
      id: "64b000000000000000000031",
      href: "/content/authors/64b000000000000000000031",
      name: "Ana Gómez",
      avatarUrl: "https://example.public.blob.vercel-storage.com/ana.png",
      avatarAlt: "Foto de Ana",
      status: "published",
      updated: "22/11 10:00 · Admin",
    },
    {
      id: "64b000000000000000000032",
      href: "/content/authors/64b000000000000000000032",
      name: "Juan Pérez",
      status: "draft",
      updated: "22/11 10:05 · Admin",
    },
  ];

  it("renders avatar thumbnails, initials fallback, status chips, and Nueva persona CTA", async () => {
    const ui = await AuthorsListView({
      newHref: "/content/authors/new",
      currentQuery: "",
      page: 1,
      pageSize: 25,
      total: 2,
      rows: sampleRows,
    });
    render(ui);

    expect(
      screen.getByRole("link", { name: /Nueva persona/i }),
    ).toHaveAttribute("href", "/content/authors/new");
    expect(screen.getAllByAltText("Foto de Ana").length).toBeGreaterThan(0);
    const fallbacks = screen.getAllByText("JP");
    expect(fallbacks.length).toBeGreaterThan(0);
    expect(fallbacks[0]!.className).toContain("bg-primary/12");
    expect(fallbacks[0]!.className).toContain("text-primary");
    expect(screen.getAllByText("Publicado").length).toBeGreaterThan(0);
    expect(screen.getAllByText("Borrador").length).toBeGreaterThan(0);
  });

  it("pages through the shared Pagination with numbered links, previous and next", async () => {
    const ui = await AuthorsListView({
      newHref: undefined,
      currentQuery: "ana",
      page: 2,
      pageSize: 25,
      total: 60,
      rows: sampleRows,
    });
    render(ui);

    expect(
      screen.getByRole("navigation", { name: "Paginación" }),
    ).toBeDefined();
    const current = screen.getByRole("link", { name: "Página 2" });
    expect(current).toHaveAttribute("aria-current", "page");
    expect(
      screen.getByRole("link", { name: "Página 3" }).getAttribute("href"),
    ).toContain("page=3");
    expect(screen.getByRole("link", { name: "Página anterior" })).toBeDefined();
    expect(
      screen.getByRole("link", { name: "Página siguiente" }),
    ).toBeDefined();
  });

  it("renders empty filtered state with Limpiar filtros and hides Nueva persona when read-only", async () => {
    const ui = await AuthorsListView({
      newHref: undefined,
      currentQuery: "inexistente",
      page: 1,
      pageSize: 25,
      total: 0,
      rows: [],
    });
    const { container } = render(ui);

    expect(container.querySelector('[data-slot="empty-state"]')).not.toBeNull();
    expect(
      screen.queryByRole("link", { name: /Nueva persona/i }),
    ).not.toBeInTheDocument();
    expect(
      screen.getByText("No encontramos nada con esos filtros."),
    ).toBeInTheDocument();
    expect(
      screen.getAllByRole("link", { name: "Limpiar filtros" }).length,
    ).toBeGreaterThan(0);
  });
});
