import {
  Button,
  Container,
  Divider,
  EmptyState,
  PageHeader,
  SectionHeader,
  Skeleton,
  Spinner,
} from "@idcr/ui";
import { Inbox, Plus } from "lucide-react";
import { Group } from "../frame";

export function DividerSection() {
  return (
    <>
      <Group label="Horizontal">
        <div className="w-full">
          <Divider />
        </div>
      </Group>
      <Group label="Vertical">
        <div className="flex h-12 items-center gap-4">
          <span>Left</span>
          <Divider variant="vertical" />
          <span>Right</span>
        </div>
      </Group>
    </>
  );
}

export function ContainerSection() {
  return (
    <div className="flex flex-col gap-3">
      {(["sm", "md", "default"] as const).map((size) => (
        <Container
          key={size}
          size={size}
          className="w-full rounded-md border border-dashed border-border py-3 text-sm"
        >
          Container size {size}
        </Container>
      ))}
    </div>
  );
}

export function SectionHeaderSection() {
  return (
    <SectionHeader
      title="Our community"
      description="Who we are and how we gather."
      headingAs="h3"
    />
  );
}

export function PageHeaderSection() {
  return (
    <div className="flex flex-col gap-8">
      <PageHeader
        title="Pages"
        description="Everything published on the site."
        actions={
          <Button size="sm">
            <Plus /> New page
          </Button>
        }
      />
      <PageHeader
        size="compact"
        title="Compact header"
        description="Sticky editor bar."
      />
      <PageHeader
        align="center"
        title="Not found"
        description="This page does not exist."
      />
    </div>
  );
}

export function EmptyStateSection() {
  return (
    <div className="grid gap-4 md:grid-cols-2">
      <EmptyState
        icon={<Inbox className="size-8" />}
        title="No messages"
        description="New messages will show up here."
        action={<Button size="sm">Compose</Button>}
      />
      <EmptyState size="sm" description="Nothing selected." />
    </div>
  );
}

export function SkeletonSection() {
  return (
    <div className="flex max-w-md flex-col gap-3" aria-hidden="true">
      <Skeleton className="h-6 w-2/3" />
      <Skeleton className="h-4 w-full" />
      <Skeleton className="h-4 w-5/6" />
      <Skeleton className="size-12 rounded-full" />
    </div>
  );
}

export function SpinnerSection() {
  return (
    <Group label="Sizes">
      <Spinner label="Loading small" size="sm" />
      <Spinner label="Loading large" size="lg" />
    </Group>
  );
}
