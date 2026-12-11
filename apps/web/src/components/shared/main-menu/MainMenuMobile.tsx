"use client";

import { cn } from "@idcr/ui";
import { Link, usePathname } from "@src/i18n/routing";
import type { MenuItem } from "@src/types/MenuItem";

export interface MainMenuMobileProps {
  readonly menuItems: MenuItem[];
  readonly onSelect?: () => void;
}

export const MainMenuMobile = ({
  menuItems,
  onSelect,
}: MainMenuMobileProps) => {
  const path = usePathname();

  return (
    <nav className="sm:hidden">
      <div className="space-y-1 pb-4 pt-2">
        {menuItems.map((item) => {
          const isActive = path.startsWith(`/${item.groupLink.slug}`);
          return (
            <Link
              key={item.groupName}
              href={`/${item.groupLink.slug}`}
              onClick={onSelect}
              className={cn(
                "block border-l-4 py-2.5 pl-3 pr-4 min-h-11 text-base font-medium transition-colors",
                isActive
                  ? "border-primary bg-primary/10 text-primary"
                  : "border-transparent text-muted-foreground hover:border-border hover:bg-accent hover:text-accent-foreground",
              )}
            >
              {item.groupName}
            </Link>
          );
        })}
      </div>
    </nav>
  );
};
