"use client";

import { cn } from "@idcr/ui";
import { Link, usePathname } from "@src/i18n/routing";
import type { MenuItem } from "@src/types/MenuItem";

export interface MainMenuDesktopProps {
  readonly menuItems: MenuItem[];
}

export const MainMenuDesktop = ({ menuItems }: MainMenuDesktopProps) => {
  const path = usePathname();

  return (
    <div className="hidden sm:ml-6 sm:flex sm:space-x-8">
      {menuItems.map((item) => {
        const isActive = path.startsWith(`/${item.groupLink.slug}`);
        return (
          <Link
            key={item.groupName}
            href={`/${item.groupLink.slug}`}
            className={cn(
              "inline-flex items-center border-b-2 px-1 pt-1 text-sm font-medium transition-colors",
              isActive
                ? "border-primary text-foreground"
                : "border-transparent text-muted-foreground hover:border-border hover:text-foreground",
            )}
          >
            {item.groupName}
          </Link>
        );
      })}
    </div>
  );
};
