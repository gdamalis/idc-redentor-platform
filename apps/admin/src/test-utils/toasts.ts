import { act } from "@testing-library/react";
import { toast } from "@idcr/ui";

/**
 * The toast store is module-level, so a toast raised by one test is still in
 * it for the next. Replace the store's single slot with a dismissed toast so
 * the next test's `<Toaster />` starts empty.
 */
export function resetToasts() {
  act(() => {
    toast({ title: "reset" }).dismiss();
  });
}
