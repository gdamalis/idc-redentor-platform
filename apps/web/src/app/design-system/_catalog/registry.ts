/**
 * The design-system catalog's single list of sections. `registry.test.ts` fails when a runtime
 * export of `@idcr/ui` (or `@idcr/ui/theme`) is in neither a section nor `NON_VISUAL_EXPORTS`,
 * so adding a primitive without drawing it turns the suite red.
 * See docs/architecture/design-system.md (live catalog).
 */
export interface CatalogSection {
  /** kebab-case, unique; also the `data-catalog-section` value. */
  readonly id: string;
  readonly title: string;
  /** Runtime export names this section demonstrates. */
  readonly exports: readonly string[];
  /** Present when the section has an overlay the tests open through `[data-catalog-open="<id>"]`. */
  readonly overlay?: {
    /**
     * How many `[data-catalog-open]` triggers the section has (default 1); each is one overlay
     * state. The e2e suite runs one test per state, so a test's time never grows with the count,
     * and fails when the page draws a different number.
     */
    readonly states?: number;
    /**
     * CSS selector matching only the open overlay's own element (never a static element of the
     * page, such as an inline Notice). The e2e suite waits for it, then scans exactly it with axe.
     */
    readonly scope: string;
    readonly role:
      | "dialog"
      | "alertdialog"
      | "menu"
      | "listbox"
      | "tooltip"
      | "status"
      | "region";
  };
}

export const CATALOG_SECTIONS = [
  {
    id: "foundations",
    title: "Foundations",
    exports: ["LOGO", "BRAND_COLORS", "BRAND_FONTS", "ELEVATIONS"],
  },
  { id: "typography", title: "Typography", exports: ["Typography"] },
  { id: "button", title: "Button", exports: ["Button", "buttonVariants"] },
  { id: "input", title: "Input", exports: ["Input"] },
  { id: "textarea", title: "Textarea", exports: ["Textarea"] },
  { id: "label", title: "Label", exports: ["Label"] },
  { id: "checkbox", title: "Checkbox", exports: ["Checkbox"] },
  {
    id: "select",
    title: "Select",
    exports: [
      "Select",
      "SelectGroup",
      "SelectValue",
      "SelectTrigger",
      "SelectContent",
      "SelectLabel",
      "SelectItem",
      "SelectSeparator",
      "SelectScrollUpButton",
      "SelectScrollDownButton",
    ],
    overlay: { scope: '[role="listbox"][data-state="open"]', role: "listbox" },
  },
  { id: "field", title: "Field", exports: ["Field"] },
  {
    id: "dialog",
    title: "Dialog",
    exports: [
      "Dialog",
      "DialogTrigger",
      "DialogClose",
      "DialogPortal",
      "DialogOverlay",
      "DialogContent",
      "DialogHeader",
      "DialogFooter",
      "DialogTitle",
      "DialogDescription",
    ],
    overlay: { scope: '[role="dialog"][data-state="open"]', role: "dialog" },
  },
  {
    id: "confirm-dialog",
    title: "Confirm dialog",
    exports: ["ConfirmDialog"],
    overlay: {
      scope: '[role="dialog"][data-state="open"]',
      role: "dialog",
      states: 3,
    },
  },
  {
    id: "dropdown-menu",
    title: "Dropdown menu",
    exports: [
      "DropdownMenu",
      "DropdownMenuTrigger",
      "DropdownMenuContent",
      "DropdownMenuItem",
      "DropdownMenuCheckboxItem",
      "DropdownMenuRadioItem",
      "DropdownMenuLabel",
      "DropdownMenuSeparator",
      "DropdownMenuShortcut",
      "DropdownMenuGroup",
      "DropdownMenuPortal",
      "DropdownMenuSub",
      "DropdownMenuSubContent",
      "DropdownMenuSubTrigger",
      "DropdownMenuRadioGroup",
    ],
    overlay: { scope: '[role="menu"][data-state="open"]', role: "menu" },
  },
  {
    id: "action-menu",
    title: "Action menu",
    exports: ["ActionMenu"],
    overlay: { scope: '[role="menu"][data-state="open"]', role: "menu" },
  },
  {
    id: "card",
    title: "Card",
    exports: [
      "Card",
      "CardHeader",
      "CardFooter",
      "CardTitle",
      "CardDescription",
      "CardContent",
    ],
  },
  {
    id: "table",
    title: "Table",
    exports: [
      "Table",
      "TableHeader",
      "TableBody",
      "TableFooter",
      "TableHead",
      "TableRow",
      "TableCell",
      "TableCaption",
    ],
  },
  { id: "notice", title: "Notice", exports: ["Notice"] },
  { id: "badge", title: "Badge", exports: ["Badge", "badgeVariants"] },
  {
    id: "avatar",
    title: "Avatar",
    exports: ["Avatar", "AvatarImage", "AvatarFallback", "avatarVariants"],
  },
  {
    id: "tabs",
    title: "Tabs",
    exports: ["Tabs", "TabsList", "TabsTrigger", "TabsContent"],
  },
  { id: "pagination", title: "Pagination", exports: ["Pagination"] },
  {
    id: "segmented-toggle",
    title: "Segmented toggle",
    exports: ["SegmentedToggle", "SegmentedToggleItem"],
  },
  {
    id: "sidebar",
    title: "Sidebar",
    exports: [
      "Sidebar",
      "SidebarHeader",
      "SidebarNav",
      "SidebarGroup",
      "SidebarGroupLabel",
      "SidebarItem",
      "SidebarItemLabel",
      "SidebarFooter",
      "SidebarTooltipProvider",
      "SidebarTooltipItem",
      "sidebarItemVariants",
    ],
  },
  { id: "divider", title: "Divider", exports: ["Divider"] },
  { id: "container", title: "Container", exports: ["Container"] },
  {
    id: "section-header",
    title: "Section header",
    exports: ["SectionHeader"],
  },
  { id: "page-header", title: "Page header", exports: ["PageHeader"] },
  { id: "empty-state", title: "Empty state", exports: ["EmptyState"] },
  { id: "skeleton", title: "Skeleton", exports: ["Skeleton"] },
  {
    id: "tooltip",
    title: "Tooltip",
    exports: ["Tooltip", "TOOLTIP_CONTENT_CLASSES"],
    overlay: {
      scope: '[data-radix-popper-content-wrapper]:has([role="tooltip"])',
      role: "tooltip",
    },
  },
  { id: "spinner", title: "Spinner", exports: ["Spinner"] },
  {
    id: "toast",
    title: "Toast",
    exports: [
      "Toast",
      "ToastProvider",
      "ToastViewport",
      "ToastTitle",
      "ToastDescription",
      "ToastClose",
      "ToastAction",
      "Toaster",
      "useToast",
      "toast",
    ],
    overlay: {
      scope: '[role="region"] li[data-state="open"]',
      role: "status",
      states: 2,
    },
  },
  { id: "theme-toggle", title: "Theme toggle", exports: ["ThemeToggle"] },
] as const satisfies readonly CatalogSection[];

export type CatalogSectionId = (typeof CATALOG_SECTIONS)[number]["id"];

/** Runtime exports with nothing to draw, each with the reason. */
export const NON_VISUAL_EXPORTS = {
  cn: "class-name helper",
  Z_LAYERS: "z-index numbers, used by every overlay shown",
  MOTION_DURATIONS: "animation timings; screenshots disable animation",
  BRAND_COLOR_CSS_VARS: "CSS variable names behind the brand swatches",
  BRAND_DARK_COLORS: "dark-mode hex mirror of tokens.css for non-CSS surfaces",
  hexToRgba: "hex-to-rgba color helper for non-CSS surfaces",
  getPaginationRange: "page-number maths behind Pagination",
  ThemeProvider: "wraps the catalog itself",
} as const satisfies Record<string, string>;
