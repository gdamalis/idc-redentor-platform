"use client";

import { Toaster } from "@idcr/ui";
import { ThemeToggle } from "@idcr/ui/theme";
import type { ReactNode } from "react";
import { SectionFrame } from "./frame";
import { CATALOG_SECTIONS, type CatalogSectionId } from "./registry";
import {
  AvatarSection,
  BadgeSection,
  CardSection,
  NoticeSection,
  TableSection,
} from "./sections/data";
import { Foundations, TypographySection } from "./sections/foundations";
import {
  ButtonSection,
  CheckboxSection,
  FieldSection,
  InputSection,
  LabelSection,
  SelectSection,
  TextareaSection,
} from "./sections/forms";
import {
  ContainerSection,
  DividerSection,
  EmptyStateSection,
  PageHeaderSection,
  SectionHeaderSection,
  SkeletonSection,
  SpinnerSection,
} from "./sections/layout";
import {
  PaginationSection,
  SegmentedToggleSection,
  SidebarSection,
  TabsSection,
} from "./sections/navigation";
import {
  ActionMenuSection,
  ConfirmDialogSection,
  DialogSection,
  DropdownMenuSection,
  ToastSection,
  TooltipSection,
} from "./sections/overlays";
import { THEME_TOGGLE_LABELS, ThemeToggleSection } from "./sections/theme";

/** One renderer per registry id: a missing or extra key fails type-check. */
const SECTION_RENDERERS = {
  foundations: Foundations,
  typography: TypographySection,
  button: ButtonSection,
  input: InputSection,
  textarea: TextareaSection,
  label: LabelSection,
  checkbox: CheckboxSection,
  select: SelectSection,
  field: FieldSection,
  dialog: DialogSection,
  "confirm-dialog": ConfirmDialogSection,
  "dropdown-menu": DropdownMenuSection,
  "action-menu": ActionMenuSection,
  card: CardSection,
  table: TableSection,
  notice: NoticeSection,
  badge: BadgeSection,
  avatar: AvatarSection,
  tabs: TabsSection,
  pagination: PaginationSection,
  "segmented-toggle": SegmentedToggleSection,
  sidebar: SidebarSection,
  divider: DividerSection,
  container: ContainerSection,
  "section-header": SectionHeaderSection,
  "page-header": PageHeaderSection,
  "empty-state": EmptyStateSection,
  skeleton: SkeletonSection,
  tooltip: TooltipSection,
  spinner: SpinnerSection,
  toast: ToastSection,
  "theme-toggle": ThemeToggleSection,
} as const satisfies Record<CatalogSectionId, () => ReactNode>;

export function Catalog() {
  return (
    <>
      <header className="border-b border-border bg-card">
        <div className="mx-auto flex max-w-6xl flex-col gap-4 px-4 py-6">
          <div className="flex items-center justify-between gap-4">
            <h1 className="font-serif text-4xl font-bold">Design system</h1>
            <ThemeToggle variant="outline" labels={THEME_TOGGLE_LABELS} />
          </div>
          <nav aria-label="Catalog sections">
            <ul className="flex flex-wrap gap-x-4 gap-y-2 text-sm">
              {CATALOG_SECTIONS.map((section) => (
                <li key={section.id}>
                  <a
                    href={`#${section.id}-heading`}
                    className="text-primary underline-offset-4 hover:underline"
                  >
                    {section.title}
                  </a>
                </li>
              ))}
            </ul>
          </nav>
        </div>
      </header>
      <main className="mx-auto flex max-w-6xl flex-col gap-8 px-4 py-8">
        {CATALOG_SECTIONS.map((section) => {
          const Render = SECTION_RENDERERS[section.id];
          return (
            <SectionFrame
              key={section.id}
              id={section.id}
              title={section.title}
            >
              <Render />
            </SectionFrame>
          );
        })}
      </main>
      <Toaster closeLabel="Close" label="Notifications" />
    </>
  );
}
