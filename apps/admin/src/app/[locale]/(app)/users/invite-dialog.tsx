"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
  Button,
  Input,
  Notice,
} from "@idcr/ui";
import { inviteUserAction } from "./actions";
import type { InviteUserResult } from "./actions";
import { useToastingAction } from "@src/components/feedback/use-toasting-action";
import {
  useRbacErrorResolver,
  useUsersRbacErrorMessage,
} from "../roles/rbac-error-message";

export interface InviteDialogRole {
  readonly id: string;
  readonly name: string;
  readonly key?: string;
}

interface InviteDialogProps {
  readonly roles: readonly InviteDialogRole[];
}

/**
 * The invite modal: email `<Input>` + role checkboxes, `useActionState`, and
 * server-authoritative Zod validation surfaced via `fieldErrors`/`rbac.errors`.
 * `Dialog.Title` is present (required for an accessible modal — see
 * `@idcr/ui`'s `Dialog`).
 *
 * Non-`invalid` failures (including `provision-failed` when server-side
 * Firebase reconciliation or password-set link generation fails, ICR-182)
 * surface as destructive toasts via `useToastingAction` +
 * `useRbacErrorResolver("users")` while keeping the dialog open for retry —
 * distinct from `users.invite.deliveryFailed`, which indicates the invite was
 * saved in Mongo but Resend delivery failed.
 *
 * **ICR-128 P1 fix.** This used to close itself unconditionally on
 * `state.ok`, which is exactly how a swallowed email-delivery failure became
 * a silent success: the admin saw the dialog close and had no way to know
 * the invite was never delivered. It no longer auto-closes on success at
 * all — instead it surfaces the three distinct outcomes `inviteUserAction`
 * can now report (`data.emailSent` / `data.refreshed`) as an inline message
 * and lets the admin dismiss it themselves via Cancel. (No manual form-reset
 * logic is needed here: React resets an uncontrolled `<form action={fn}>`'s
 * fields itself once the action settles, for every outcome — success,
 * warning, or a validation `fieldErrors` refusal alike.) A retry after a
 * delivery-failure warning is re-entering the email and clicking Submit
 * again; `createInvite` refreshes rather than conflicting either way, so a
 * retry can never hit a stale-conflict dead end (see invite.service.ts).
 *
 * **ICR-128 P2 fix.** `useActionState`'s result outlives the dialog closing —
 * React has no imperative way to reset it — so reopening the dialog to
 * invite a *different* person used to immediately show the *previous*
 * attempt's outcome. The delivery-failure warning is the dangerous case: an
 * admin opens the dialog fresh and sees "we couldn't send the email", which
 * actually refers to someone else entirely. Fixed by giving the form
 * subtree a `key` that changes every time the dialog opens (`sessionId`),
 * which remounts it — including a brand-new `useActionState` with no prior
 * result — instead of trying to reset state React doesn't let you reset.
 */
export function InviteDialog({ roles }: InviteDialogProps) {
  const [open, setOpen] = useState(false);
  const [sessionId, setSessionId] = useState(0);
  const t = useTranslations("users.invite");
  const tCommon = useTranslations("common");

  function handleOpenChange(nextOpen: boolean) {
    if (nextOpen) setSessionId((id) => id + 1);
    setOpen(nextOpen);
  }

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogTrigger asChild>
        <Button size="sm">{t("trigger")}</Button>
      </DialogTrigger>
      <DialogContent closeLabel={tCommon("close")}>
        <InviteForm key={sessionId} roles={roles} />
      </DialogContent>
    </Dialog>
  );
}

interface InviteFormProps {
  readonly roles: readonly InviteDialogRole[];
}

function InviteForm({ roles }: InviteFormProps) {
  const t = useTranslations("users.invite");
  const tSystem = useTranslations("roles.system");
  // The result is a toast (the dialog stays open as before, so a retry is one
  // click). `invalid` stays inline: typed fields the invitee's admin fixes.
  const [state, formAction, isPending] = useToastingAction<InviteUserResult>(
    inviteUserAction,
    {
      success: (outcome) =>
        outcome.emailSent
          ? outcome.refreshed
            ? t("resentSuccess")
            : t("sentSuccess")
          : { title: t("deliveryFailed"), variant: "destructive" },
      errorMessage: useRbacErrorResolver("users"),
      inlineReasons: ["invalid"],
    },
  );
  const inlineMessage = useUsersRbacErrorMessage(
    state?.ok === false && state.reason === "invalid" ? state : undefined,
  );
  const fieldErrors = state?.ok === false ? state.fieldErrors : undefined;

  return (
    <form action={formAction} className="flex flex-col gap-4">
      <DialogHeader>
        <DialogTitle>{t("title")}</DialogTitle>
        <DialogDescription>{t("description")}</DialogDescription>
      </DialogHeader>

      <div className="flex flex-col gap-1.5">
        <label
          htmlFor="invite-email"
          className="text-xs font-medium text-muted-foreground"
        >
          {t("emailLabel")}
        </label>
        <Input
          id="invite-email"
          name="email"
          type="email"
          required
          disabled={isPending}
        />
        {fieldErrors?.email && (
          <span role="alert" className="text-xs text-destructive-text">
            {fieldErrors.email[0]}
          </span>
        )}
      </div>

      <fieldset className="flex flex-col gap-1.5">
        <legend className="text-xs font-medium text-muted-foreground">
          {t("rolesLabel")}
        </legend>
        <div className="flex flex-col gap-1">
          {roles.map((role) => (
            <label key={role.id} className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                name="roleIds"
                value={role.id}
                disabled={isPending}
              />
              {role.key ? tSystem(`${role.key}.name`) : role.name}
            </label>
          ))}
        </div>
        {fieldErrors?.roleIds && (
          <span role="alert" className="text-xs text-destructive-text">
            {fieldErrors.roleIds[0]}
          </span>
        )}
      </fieldset>

      {inlineMessage && <Notice variant="error">{inlineMessage}</Notice>}

      <DialogFooter>
        <DialogClose asChild>
          <Button type="button" variant="outline" disabled={isPending}>
            {t("cancel")}
          </Button>
        </DialogClose>
        <Button type="submit" disabled={isPending}>
          {t("submit")}
        </Button>
      </DialogFooter>
    </form>
  );
}
