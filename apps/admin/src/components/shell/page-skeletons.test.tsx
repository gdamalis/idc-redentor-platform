import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import {
  EditorPageSkeleton,
  ListPageSkeleton,
  PageSkeleton,
  TablePageSkeleton,
} from "./page-skeletons";

const FOCUSABLE = "a, button, input, select, textarea, [tabindex]";

describe("page skeletons", () => {
  it.each([
    ["PageSkeleton", <PageSkeleton key="a" label="Cargando…" />],
    ["TablePageSkeleton", <TablePageSkeleton key="b" label="Cargando…" />],
    ["ListPageSkeleton", <ListPageSkeleton key="c" label="Cargando…" />],
    [
      "ListPageSkeleton grid",
      <ListPageSkeleton key="d" label="Cargando…" variant="grid" />,
    ],
    ["EditorPageSkeleton", <EditorPageSkeleton key="e" label="Cargando…" />],
  ])(
    "%s is a busy status region with the label and no focusable element",
    (_n, el) => {
      const { container } = render(el);
      const status = screen.getByRole("status");
      expect(status).toHaveAttribute("aria-busy", "true");
      expect(status).toHaveTextContent("Cargando…");
      expect(container.querySelectorAll(FOCUSABLE)).toHaveLength(0);
      expect(
        container.querySelectorAll('[data-slot="skeleton"]').length,
      ).toBeGreaterThan(2);
    },
  );
});
