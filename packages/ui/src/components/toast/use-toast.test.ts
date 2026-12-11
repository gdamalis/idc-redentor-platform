import { describe, expect, it } from "vitest";

import { reducer } from "./use-toast";

const make = (id: string, extra: object = {}) => ({ id, open: true, ...extra });

describe("toast reducer", () => {
  it("ADD_TOAST keeps only the newest toast (TOAST_LIMIT is 1)", () => {
    const first = reducer(
      { toasts: [] },
      { type: "ADD_TOAST", toast: make("1") },
    );
    const second = reducer(first, { type: "ADD_TOAST", toast: make("2") });
    expect(second.toasts.map((t) => t.id)).toEqual(["2"]);
  });

  it("UPDATE_TOAST merges fields by id and leaves others alone", () => {
    const state = { toasts: [make("1", { title: "old" })] };
    const next = reducer(state, {
      type: "UPDATE_TOAST",
      toast: { id: "1", title: "new" },
    });
    expect(next.toasts[0]).toMatchObject({ id: "1", title: "new", open: true });
    const untouched = reducer(state, {
      type: "UPDATE_TOAST",
      toast: { id: "9", title: "x" },
    });
    expect(untouched.toasts[0]).toMatchObject({ title: "old" });
  });

  it("DISMISS_TOAST closes one toast by id, or every toast without an id", () => {
    const state = { toasts: [make("1"), make("2")] };
    const one = reducer(state, { type: "DISMISS_TOAST", toastId: "1" });
    expect(one.toasts.map((t) => t.open)).toEqual([false, true]);
    const all = reducer(state, { type: "DISMISS_TOAST" });
    expect(all.toasts.map((t) => t.open)).toEqual([false, false]);
  });

  it("REMOVE_TOAST drops one toast by id, or all without an id", () => {
    const state = { toasts: [make("1"), make("2")] };
    expect(
      reducer(state, { type: "REMOVE_TOAST", toastId: "1" }).toasts.map(
        (t) => t.id,
      ),
    ).toEqual(["2"]);
    expect(reducer(state, { type: "REMOVE_TOAST" }).toasts).toEqual([]);
  });
});
