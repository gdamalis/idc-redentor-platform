import { afterEach, describe, expect, it, vi } from "vitest";
import { useState } from "react";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Toaster } from "@idcr/ui";
import type { ActionResult } from "@src/service/types";
import { resetToasts } from "@src/test-utils/toasts";
import { useToastingAction } from "./use-toasting-action";

function Harness({
  action,
  inlineReasons,
  success = "Saved!",
}: {
  readonly action: (
    prev: ActionResult | undefined,
    formData: FormData,
  ) => Promise<ActionResult>;
  readonly inlineReasons?: readonly ("invalid" | "conflict")[];
  readonly success?: Parameters<typeof useToastingAction>[1]["success"];
}) {
  const [shown, setShown] = useState(true);
  const [state, formAction] = useToastingAction(action, {
    success,
    errorMessage: (result) => (result.ok ? null : `Failed: ${result.reason}`),
    inlineReasons,
  });
  return (
    <>
      <Toaster />
      {shown && (
        <form action={formAction}>
          <button type="submit">go</button>
        </form>
      )}
      <button type="button" onClick={() => setShown(false)}>
        hide
      </button>
      <output data-testid="state">
        {state ? JSON.stringify(state) : "none"}
      </output>
    </>
  );
}

describe("useToastingAction", () => {
  afterEach(() => resetToasts());

  it("raises a default toast with the success text", async () => {
    const user = userEvent.setup();
    const action = vi.fn().mockResolvedValue({ ok: true, data: undefined });
    render(<Harness action={action} />);
    await user.click(screen.getByRole("button", { name: "go" }));
    expect(await screen.findByText("Saved!")).toBeInTheDocument();
    // The toast is raised inside the action, before useActionState commits the
    // result, so the state output lags the toast by a render.
    await waitFor(() =>
      expect(screen.getByTestId("state")).toHaveTextContent('"ok":true'),
    );
  });

  it("raises a destructive toast when the success outcome says so", async () => {
    const user = userEvent.setup();
    const action = vi.fn().mockResolvedValue({ ok: true, data: undefined });
    render(
      <Harness
        action={action}
        success={() => ({
          title: "Saved but not delivered",
          variant: "destructive",
        })}
      />,
    );
    await user.click(screen.getByRole("button", { name: "go" }));
    const text = await screen.findByText("Saved but not delivered");
    expect(text.closest("li")?.className).toContain("bg-destructive");
  });

  it("raises a destructive toast for a failure", async () => {
    const user = userEvent.setup();
    const action = vi
      .fn()
      .mockResolvedValue({ ok: false, reason: "forbidden" });
    render(<Harness action={action} />);
    await user.click(screen.getByRole("button", { name: "go" }));
    const text = await screen.findByText("Failed: forbidden");
    expect(text.closest("li")?.className).toContain("bg-destructive");
  });

  it("skips the toast for an inline reason and still returns the result", async () => {
    const user = userEvent.setup();
    const action = vi.fn().mockResolvedValue({ ok: false, reason: "invalid" });
    render(<Harness action={action} inlineReasons={["invalid"]} />);
    await user.click(screen.getByRole("button", { name: "go" }));
    expect(await screen.findByText(/"reason":"invalid"/)).toBeInTheDocument();
    expect(screen.queryByText("Failed: invalid")).toBeNull();
  });

  it("still toasts when the form unmounts as the action resolves", async () => {
    const user = userEvent.setup();
    let resolve: (value: ActionResult) => void = () => {};
    const action = vi.fn(() => new Promise<ActionResult>((r) => (resolve = r)));
    render(<Harness action={action} />);
    await user.click(screen.getByRole("button", { name: "go" }));
    await user.click(screen.getByRole("button", { name: "hide" }));
    resolve({ ok: true, data: undefined });
    expect(await screen.findByText("Saved!")).toBeInTheDocument();
  });
});
