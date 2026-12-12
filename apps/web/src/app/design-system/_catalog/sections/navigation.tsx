"use client";

import {
  Badge,
  Pagination,
  SegmentedToggle,
  SegmentedToggleItem,
  Sidebar,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarItem,
  SidebarItemLabel,
  SidebarNav,
  SidebarTooltipItem,
  SidebarTooltipProvider,
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from "@idcr/ui";
import { FileText, Home, Settings } from "lucide-react";
import { Group } from "../frame";

const PAGINATION_LABELS = {
  navigation: "Pagination",
  previous: "Previous page",
  next: "Next page",
  page: (page: number) => `Page ${page}`,
} as const;

export function TabsSection() {
  return (
    <Tabs defaultValue="about" className="max-w-md">
      <TabsList>
        <TabsTrigger value="about">About</TabsTrigger>
        <TabsTrigger value="events" badge={<Badge variant="info">3</Badge>}>
          Events
        </TabsTrigger>
        <TabsTrigger value="archive" disabled>
          Archive
        </TabsTrigger>
      </TabsList>
      <TabsContent value="about" className="pt-3 text-sm">
        About the community.
      </TabsContent>
      <TabsContent value="events" className="pt-3 text-sm">
        Upcoming events.
      </TabsContent>
    </Tabs>
  );
}

export function PaginationSection() {
  return (
    <>
      {[1, 5, 10].map((page) => (
        <Group
          key={page}
          label={
            page === 1 ? "First page" : page === 5 ? "Middle page" : "Last page"
          }
        >
          <Pagination
            page={page}
            totalPages={10}
            labels={PAGINATION_LABELS}
            onPageChange={() => {}}
          />
        </Group>
      ))}
    </>
  );
}

export function SegmentedToggleSection() {
  return (
    <>
      <Group label="Default size">
        <SegmentedToggle aria-label="View mode" defaultValue="list">
          <SegmentedToggleItem value="list">List</SegmentedToggleItem>
          <SegmentedToggleItem value="grid">Grid</SegmentedToggleItem>
          <SegmentedToggleItem value="map" disabled>
            Map
          </SegmentedToggleItem>
        </SegmentedToggle>
      </Group>
      <Group label="Small size">
        <SegmentedToggle aria-label="Density" defaultValue="compact">
          <SegmentedToggleItem size="sm" value="compact">
            Compact
          </SegmentedToggleItem>
          <SegmentedToggleItem size="sm" value="roomy">
            Roomy
          </SegmentedToggleItem>
        </SegmentedToggle>
      </Group>
    </>
  );
}

function SidebarExample({ collapsed }: { readonly collapsed: boolean }) {
  const items = [
    { label: "Home", icon: Home, active: true },
    { label: "Pages", icon: FileText, active: false },
    { label: "Settings", icon: Settings, active: false },
  ] as const;
  return (
    <Sidebar
      collapsed={collapsed}
      aria-label={collapsed ? "Collapsed sidebar" : "Expanded sidebar"}
      className="min-h-72 rounded-md border"
    >
      <SidebarHeader>
        <span className="text-sm font-semibold">Admin</span>
      </SidebarHeader>
      <SidebarNav
        aria-label={collapsed ? "Collapsed navigation" : "Expanded navigation"}
      >
        <SidebarGroup>
          <SidebarGroupLabel>Content</SidebarGroupLabel>
          {items.map(({ label, icon: Icon, active }) => (
            <SidebarTooltipItem
              key={label}
              collapsed={collapsed}
              tooltip={label}
            >
              <SidebarItem active={active} aria-label={label}>
                <Icon aria-hidden="true" />
                <SidebarItemLabel className={collapsed ? "sr-only" : undefined}>
                  {label}
                </SidebarItemLabel>
              </SidebarItem>
            </SidebarTooltipItem>
          ))}
          <SidebarItem disabled aria-label="Disabled item">
            <Settings aria-hidden="true" />
            <SidebarItemLabel className={collapsed ? "sr-only" : undefined}>
              Disabled
            </SidebarItemLabel>
          </SidebarItem>
        </SidebarGroup>
      </SidebarNav>
      <SidebarFooter>
        <span
          className={collapsed ? "sr-only" : "text-xs text-muted-foreground"}
        >
          v1.0
        </span>
      </SidebarFooter>
    </Sidebar>
  );
}

export function SidebarSection() {
  return (
    <SidebarTooltipProvider>
      <div className="flex flex-wrap items-start gap-6">
        <SidebarExample collapsed={false} />
        <SidebarExample collapsed />
      </div>
    </SidebarTooltipProvider>
  );
}
