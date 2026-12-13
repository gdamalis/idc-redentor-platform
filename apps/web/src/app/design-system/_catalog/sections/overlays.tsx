"use client";

import {
  ActionMenu,
  Button,
  ConfirmDialog,
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuShortcut,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
  Label,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  toast,
  Tooltip,
} from "@idcr/ui";
import { Info } from "lucide-react";
import { useState } from "react";
import { Group } from "../frame";

export function DialogSection() {
  return (
    <Group label="Opens a modal dialog">
      <Dialog>
        <DialogTrigger asChild>
          <Button variant="outline" data-catalog-open="dialog">
            Open dialog
          </Button>
        </DialogTrigger>
        <DialogContent closeLabel="Close">
          <DialogHeader>
            <DialogTitle>Edit profile</DialogTitle>
            <DialogDescription>
              Make changes to the profile here. Save when you are done.
            </DialogDescription>
          </DialogHeader>
          <div className="grid gap-2">
            <Label htmlFor="catalog-dialog-role">Role</Label>
            <Select defaultValue="member">
              <SelectTrigger
                id="catalog-dialog-role"
                data-catalog-open="dialog-select"
              >
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="member">Member</SelectItem>
                <SelectItem value="editor">Editor</SelectItem>
                <SelectItem value="admin">Admin</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <DialogFooter>
            <DialogClose asChild>
              <Button variant="outline">Cancel</Button>
            </DialogClose>
            <Button>Save</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </Group>
  );
}

type ConfirmKind = "default" | "destructive" | "pending";

const CONFIRM_COPY = {
  default: {
    label: "Open confirm dialog",
    title: "Publish this page?",
    description: "Visitors will see it right away.",
    confirm: "Publish",
  },
  destructive: {
    label: "Open destructive confirm dialog",
    title: "Delete this page?",
    description: "This cannot be undone.",
    confirm: "Delete",
  },
  pending: {
    label: "Open pending confirm dialog",
    title: "Saving changes",
    description: "The confirm button shows its loading state.",
    confirm: "Saving",
  },
} as const satisfies Record<
  ConfirmKind,
  { label: string; title: string; description: string; confirm: string }
>;

function ConfirmExample({ kind }: { readonly kind: ConfirmKind }) {
  const [isOpen, setIsOpen] = useState(false);
  const copy = CONFIRM_COPY[kind];
  return (
    <>
      <Button
        variant="outline"
        data-catalog-open="confirm-dialog"
        onClick={() => setIsOpen(true)}
      >
        {copy.label}
      </Button>
      <ConfirmDialog
        open={isOpen}
        onOpenChange={setIsOpen}
        title={copy.title}
        description={copy.description}
        closeLabel="Close"
        cancelLabel="Cancel"
        confirmLabel={copy.confirm}
        variant={kind === "destructive" ? "destructive" : "default"}
        isPending={kind === "pending"}
        onConfirm={() => setIsOpen(false)}
      />
    </>
  );
}

export function ConfirmDialogSection() {
  return (
    <Group label="Default, destructive and pending (loading)">
      <ConfirmExample kind="default" />
      <ConfirmExample kind="destructive" />
      <ConfirmExample kind="pending" />
    </Group>
  );
}

export function DropdownMenuSection() {
  return (
    <Group label="Opens a menu">
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button variant="outline" data-catalog-open="dropdown-menu">
            Open menu
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent className="w-56">
          <DropdownMenuLabel>My account</DropdownMenuLabel>
          <DropdownMenuSeparator />
          <DropdownMenuGroup>
            <DropdownMenuItem>
              Profile
              <DropdownMenuShortcut>⌘P</DropdownMenuShortcut>
            </DropdownMenuItem>
            <DropdownMenuItem disabled>Billing (disabled)</DropdownMenuItem>
            <DropdownMenuItem variant="destructive">Delete</DropdownMenuItem>
          </DropdownMenuGroup>
          <DropdownMenuSeparator />
          <DropdownMenuCheckboxItem checked>
            Show hints
          </DropdownMenuCheckboxItem>
          <DropdownMenuSeparator />
          <DropdownMenuRadioGroup value="compact">
            <DropdownMenuRadioItem value="compact">
              Compact
            </DropdownMenuRadioItem>
            <DropdownMenuRadioItem value="roomy">Roomy</DropdownMenuRadioItem>
          </DropdownMenuRadioGroup>
          <DropdownMenuSeparator />
          <DropdownMenuSub>
            <DropdownMenuSubTrigger>More</DropdownMenuSubTrigger>
            <DropdownMenuSubContent>
              <DropdownMenuItem>Export</DropdownMenuItem>
            </DropdownMenuSubContent>
          </DropdownMenuSub>
        </DropdownMenuContent>
      </DropdownMenu>
    </Group>
  );
}

export function ActionMenuSection() {
  return (
    <Group label="Row actions">
      {/* ActionMenu owns its trigger, so the test hook sits on a wrapper the same size. */}
      <span className="inline-flex" data-catalog-open="action-menu">
        <ActionMenu
          triggerLabel="Row actions"
          items={[
            {
              id: "edit",
              label: "Edit",
              hint: "Change the details",
              onSelect: () => {},
            },
            {
              id: "archive",
              label: "Archive",
              disabled: true,
              onSelect: () => {},
            },
            {
              id: "delete",
              label: "Delete",
              variant: "destructive",
              onSelect: () => {},
            },
          ]}
        />
      </span>
    </Group>
  );
}

export function TooltipSection() {
  return (
    <Group label="Opens on keyboard focus or hover">
      <Tooltip content="More information" side="right">
        <Button
          variant="outline"
          size="icon"
          aria-label="More information"
          data-catalog-open="tooltip"
        >
          <Info />
        </Button>
      </Tooltip>
    </Group>
  );
}

export function ToastSection() {
  return (
    <Group label="Each button raises a toast that stays open">
      <Button
        variant="outline"
        data-catalog-open="toast"
        onClick={() =>
          toast({
            title: "Changes saved",
            description: "Your profile was updated.",
            duration: Infinity,
          })
        }
      >
        Show toast
      </Button>
      <Button
        variant="outline"
        data-catalog-open="toast"
        onClick={() =>
          toast({
            variant: "destructive",
            title: "Could not save",
            description: "Check your connection and try again.",
            duration: Infinity,
          })
        }
      >
        Show destructive toast
      </Button>
    </Group>
  );
}
