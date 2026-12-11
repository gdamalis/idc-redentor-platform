import { describe, expect, it } from "vitest";

import {
  ENTRANCE_HIDDEN,
  ENTRANCE_SHOWN,
  INSTANT,
  entranceProps,
  entranceVariants,
} from "./entrance";

describe("entranceProps", () => {
  it("reveals on first scroll into view by default, with the caller's transition", () => {
    const transition = { delay: 0.3 };
    expect(entranceProps(false, { transition })).toEqual({
      initial: ENTRANCE_HIDDEN,
      whileInView: ENTRANCE_SHOWN,
      viewport: { once: true },
      transition,
    });
  });

  it("reveals on load for the mount trigger", () => {
    expect(entranceProps(false, { trigger: "mount" })).toEqual({
      initial: ENTRANCE_HIDDEN,
      animate: ENTRANCE_SHOWN,
    });
  });

  it("treats null (server render) as not reduced", () => {
    expect(entranceProps(null)).toEqual(entranceProps(false));
  });

  it.each(["inView", "mount"] as const)(
    "renders the final state at once under reduced motion (%s)",
    (trigger) => {
      const props = entranceProps(true, {
        trigger,
        transition: { duration: 0.4, delay: 0.5 },
      });
      expect(props.animate).toEqual(ENTRANCE_SHOWN);
      expect(props.transition).toEqual(INSTANT);
      expect(props).not.toHaveProperty("whileInView");
      expect(props).not.toHaveProperty("viewport");
    },
  );

  it("keeps `initial` identical in both branches so hydration matches", () => {
    for (const trigger of ["inView", "mount"] as const) {
      expect(entranceProps(true, { trigger }).initial).toEqual(
        entranceProps(false, { trigger }).initial,
      );
    }
  });
});

describe("entranceVariants", () => {
  it("staggers the children by the given step", () => {
    const { container, item } = entranceVariants(false, {
      staggerChildren: 0.1,
    });
    expect(container.animate).toEqual({ transition: { staggerChildren: 0.1 } });
    expect(item.initial).toEqual(ENTRANCE_HIDDEN);
    expect(item.animate).toEqual(ENTRANCE_SHOWN);
  });

  it("drops the stagger and animates instantly under reduced motion", () => {
    const { container, item } = entranceVariants(true, {
      staggerChildren: 0.1,
    });
    expect(container.animate).toEqual({ transition: { staggerChildren: 0 } });
    expect(item.initial).toEqual(ENTRANCE_HIDDEN);
    expect(item.animate).toEqual({ ...ENTRANCE_SHOWN, transition: INSTANT });
  });
});
