import {
  Sidebar as UiSidebar,
  SidebarGroup,
  SidebarHeader,
  SidebarItem,
  SidebarItemLabel,
  SidebarNav,
} from "@idcr/ui";
import { NavLink } from "@src/components/shell/nav-link";
import { getTranslations } from "next-intl/server";
import type { NavItem } from "@src/components/shell/nav-items";

export async function Sidebar({
  items,
}: {
  readonly items: readonly NavItem[];
}) {
  const tShell = await getTranslations("shell");
  const tNav = await getTranslations("nav");

  return (
    <UiSidebar className="hidden md:flex">
      <SidebarHeader>
        <span className="font-serif text-base font-bold leading-tight">
          {tShell("appName")}
        </span>
        <span className="text-xs leading-tight text-muted-foreground">
          {tShell("tagline")}
        </span>
      </SidebarHeader>
      <SidebarNav aria-label={tShell("mainNavigation")}>
        <SidebarGroup>
          {items.map(({ href, labelKey, icon: Icon }) => (
            <SidebarItem key={href} asChild>
              <NavLink href={href}>
                <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                <SidebarItemLabel>{tNav(labelKey)}</SidebarItemLabel>
              </NavLink>
            </SidebarItem>
          ))}
        </SidebarGroup>
      </SidebarNav>
    </UiSidebar>
  );
}
