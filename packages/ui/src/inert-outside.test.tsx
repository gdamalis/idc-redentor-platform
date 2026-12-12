import { act, render } from "@testing-library/react";
import * as React from "react";
import { describe, expect, it } from "vitest";
import { useInertOutside } from "./inert-outside";

function Popup({
  forwarded,
}: {
  readonly forwarded?: React.Ref<HTMLDivElement>;
}) {
  const ref = useInertOutside<HTMLDivElement>(forwarded ?? null);
  return <div ref={ref} data-testid="popup" />;
}

const nextFrame = () =>
  act(
    () =>
      new Promise<void>((resolve) => requestAnimationFrame(() => resolve())),
  );

describe("useInertOutside", () => {
  it("makes the background Radix aria-hid inert while the popup is mounted, then restores it", async () => {
    const background = document.createElement("main");
    background.setAttribute("data-aria-hidden", "true");
    const untouched = document.createElement("aside");
    document.body.append(background, untouched);

    const { unmount } = render(<Popup />);
    await nextFrame();
    await nextFrame();

    expect(background.inert).toBe(true);
    expect(untouched.inert).toBeFalsy();

    unmount();
    expect(background.inert).toBe(false);
    background.remove();
    untouched.remove();
  });

  it("still forwards the ref to the consumer", () => {
    const forwarded = React.createRef<HTMLDivElement>();
    render(<Popup forwarded={forwarded} />);
    expect(forwarded.current).toBeInstanceOf(HTMLDivElement);
  });
});
