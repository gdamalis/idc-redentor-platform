"use client";

import { useActionState, useCallback, useEffect, useRef } from "react";
import { toast } from "@idcr/ui";
import type { ActionFailureReason, ActionResult } from "@src/service/types";

export type ToastingOutcome =
  | string
  | { readonly title: string; readonly variant?: "default" | "destructive" };

export interface ToastingActionOptions<T> {
  /**
   * Toast for a success; omit for none. A function may return a destructive
   * toast for a "succeeded but needs attention" outcome (an undelivered invite).
   */
  readonly success?: string | ((data: T) => ToastingOutcome | null);
  /** Toast text for a failure; `null` raises no toast. */
  readonly errorMessage: (result: ActionResult<T>) => string | null;
  /**
   * Failure reasons the caller shows inline (a field the user fixes before
   * resubmitting). They raise no toast; the result is still returned.
   */
  readonly inlineReasons?: readonly ActionFailureReason[];
}

/**
 * Wraps a `useActionState` server action so its outcome is announced as a
 * toast (docs/architecture/design-system.md, toast-vs-inline rule). The toast
 * is raised from the wrapped action itself, not from an effect, so it still
 * fires when the calling row unmounts as the page refreshes (a delete).
 * Returns the same tuple as `useActionState`, so callers can still render
 * inline reasons from the result.
 */
export function useToastingAction<T = undefined>(
  action: (
    prev: ActionResult<T> | undefined,
    formData: FormData,
  ) => Promise<ActionResult<T>>,
  options: ToastingActionOptions<T>,
) {
  const optionsRef = useRef(options);
  useEffect(() => {
    optionsRef.current = options;
  });

  const wrapped = useCallback(
    async (prev: ActionResult<T> | undefined, formData: FormData) => {
      const result = await action(prev, formData);
      const { success, errorMessage, inlineReasons } = optionsRef.current;
      if (result.ok) {
        const outcome =
          typeof success === "function" ? success(result.data) : success;
        if (typeof outcome === "string") toast({ title: outcome });
        else if (outcome) {
          toast({ title: outcome.title, variant: outcome.variant });
        }
      } else if (!inlineReasons?.includes(result.reason)) {
        const title = errorMessage(result);
        if (title) toast({ title, variant: "destructive" });
      }
      return result;
    },
    [action],
  );

  return useActionState<ActionResult<T> | undefined, FormData>(
    wrapped,
    undefined,
  );
}
