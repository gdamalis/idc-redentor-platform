import { describe, expect, it, vi } from "vitest";
import { DEFAULT_LOCALE, LOCALES } from "@idcr/content";

// `next-intl/navigation` transitively pulls in `next/navigation` which fails
// to resolve under Vitest's pnpm module graph; mock only `createNavigation`
// so `routing.ts` executes real `defineRouting(...)`.
vi.mock("next-intl/navigation", () => ({
  createNavigation: vi.fn(() => ({
    Link: vi.fn(),
    redirect: vi.fn(),
    usePathname: vi.fn(),
    useRouter: vi.fn(),
    getPathname: vi.fn(),
  })),
}));

import { routing } from "@src/i18n/routing";

describe("i18n routing", () => {
  it("derives locales and defaultLocale from @idcr/content", () => {
    expect(routing.locales).toBe(LOCALES);
    expect(routing.defaultLocale).toBe(DEFAULT_LOCALE);
  });
});
