import { PageHeader } from "@idcr/ui";

interface PlaceholderPageProps {
  readonly heading: string;
}

/** Minimal "coming soon" placeholder body shared by the route-group stub pages. */
export function PlaceholderPage({ heading }: PlaceholderPageProps) {
  return <PageHeader title={heading} />;
}
