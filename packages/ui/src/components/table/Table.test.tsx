import { createRef } from "react";
import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import {
  Table,
  TableBody,
  TableCaption,
  TableCell,
  TableFooter,
  TableHead,
  TableHeader,
  TableRow,
} from "../../index";

describe("Table", () => {
  it("renders genuine semantic table elements without an extra wrapper div and forwards ref", () => {
    const ref = createRef<HTMLTableElement>();

    const { container } = render(
      <Table ref={ref}>
        <TableCaption>Lista de roles</TableCaption>
        <TableHeader>
          <TableRow>
            <TableHead>Nombre</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          <TableRow>
            <TableCell>Admin</TableCell>
          </TableRow>
        </TableBody>
        <TableFooter>
          <TableRow>
            <TableCell>Total: 1</TableCell>
          </TableRow>
        </TableFooter>
      </Table>,
    );

    expect(container.firstElementChild?.tagName).toBe("TABLE");
    expect(ref.current).toBeInstanceOf(HTMLTableElement);
    expect(screen.getByText("Lista de roles").tagName).toBe("CAPTION");
    expect(
      screen.getByRole("columnheader", { name: "Nombre" }),
    ).toBeInTheDocument();
    expect(screen.getByRole("cell", { name: "Admin" })).toBeInTheDocument();
    expect(screen.getByRole("cell", { name: "Total: 1" })).toBeInTheDocument();
  });
});
