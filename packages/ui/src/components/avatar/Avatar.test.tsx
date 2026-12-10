import { createRef } from "react";
import { render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import {
  Avatar,
  AvatarFallback,
  AvatarImage,
  avatarVariants,
} from "../../index";

const originalImage = globalThis.Image;

function installImageStub() {
  globalThis.Image = function MockImage() {
    const listeners = new Map<string, Set<(event: { currentTarget: unknown }) => void>>();
    let currentSrc = "";

    const instance = {
      complete: false,
      naturalWidth: 0,
      crossOrigin: null as string | null,
      referrerPolicy: "",
      addEventListener(
        type: string,
        cb: (event: { currentTarget: unknown }) => void,
      ) {
        const set = listeners.get(type) ?? new Set();
        set.add(cb);
        listeners.set(type, set);
      },
      removeEventListener(
        type: string,
        cb: (event: { currentTarget: unknown }) => void,
      ) {
        listeners.get(type)?.delete(cb);
      },
      get src() {
        return currentSrc;
      },
      set src(value: string) {
        currentSrc = value;
        instance.complete = true;
        instance.naturalWidth = value.includes("broken") ? 0 : 120;
      },
    };

    return instance;
  } as unknown as typeof Image;
}

describe("Avatar", () => {
  beforeEach(() => {
    installImageStub();
  });

  afterEach(() => {
    globalThis.Image = originalImage;
  });

  it.each([
    ["sm", "size-7", "text-[11px]"],
    ["md", "size-8", "text-xs"],
    ["lg", "size-11", "text-sm"],
  ] as const)("renders size variant %s", (size, sizeClass, textClass) => {
    render(
      <Avatar size={size} data-testid="avatar">
        <AvatarFallback>AG</AvatarFallback>
      </Avatar>,
    );
    const root = screen.getByTestId("avatar");

    expect(root.className).toContain(sizeClass);
    expect(root.className).toContain(textClass);
    expect(avatarVariants({ size })).toContain(sizeClass);
  });

  it("renders loaded image with alt text and hides fallback", () => {
    render(
      <Avatar>
        <AvatarImage
          src="https://example.public.blob.vercel-storage.com/ana.png"
          alt="Foto de Ana"
        />
        <AvatarFallback>AG</AvatarFallback>
      </Avatar>,
    );

    const img = screen.getByRole("img", { name: "Foto de Ana" });
    expect(img).toHaveAttribute(
      "src",
      "https://example.public.blob.vercel-storage.com/ana.png",
    );
    expect(img.className).toContain("object-cover");
    expect(screen.queryByText("AG")).not.toBeInTheDocument();
  });

  it("renders accessible initials fallback when src is omitted or fails to load", () => {
    const { rerender } = render(
      <Avatar>
        <AvatarFallback aria-label="Juan Pérez">JP</AvatarFallback>
      </Avatar>,
    );

    const fallback = screen.getByText("JP");
    expect(fallback.className).toContain("bg-primary/12");
    expect(fallback.className).toContain("text-primary");
    expect(fallback).toHaveAttribute("aria-label", "Juan Pérez");
    expect(fallback).not.toHaveAttribute("aria-hidden");

    rerender(
      <Avatar>
        <AvatarImage
          src="https://example.com/broken.png"
          alt="Foto rota"
        />
        <AvatarFallback aria-hidden="true">JP</AvatarFallback>
      </Avatar>,
    );

    expect(screen.queryByRole("img", { name: "Foto rota" })).not.toBeInTheDocument();
    const brokenFallback = screen.getByText("JP");
    expect(brokenFallback).toHaveAttribute("aria-hidden", "true");
  });

  it("forwards ref to the avatar root element", () => {
    const ref = createRef<HTMLSpanElement>();
    render(
      <Avatar ref={ref}>
        <AvatarFallback>CR</AvatarFallback>
      </Avatar>,
    );

    expect(ref.current).toBeInstanceOf(HTMLSpanElement);
  });
});
