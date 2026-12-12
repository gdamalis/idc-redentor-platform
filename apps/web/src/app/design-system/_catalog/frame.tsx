import type { ReactNode } from "react";

/** A labelled block inside a catalog section (one variant group, one state row). */
export function Group({
  label,
  children,
}: {
  readonly label: string;
  readonly children: ReactNode;
}) {
  return (
    <div className="flex flex-col gap-2">
      <p className="text-xs font-medium uppercase text-muted-foreground">
        {label}
      </p>
      <div className="flex flex-wrap items-start gap-3">{children}</div>
    </div>
  );
}

/** The wrapper every catalog section renders in; `data-catalog-section` is the test hook. */
export function SectionFrame({
  id,
  title,
  children,
}: {
  readonly id: string;
  readonly title: string;
  readonly children: ReactNode;
}) {
  const headingId = `${id}-heading`;
  return (
    <section
      data-catalog-section={id}
      aria-labelledby={headingId}
      className="scroll-mt-24 rounded-lg border border-border bg-card p-6 text-card-foreground"
    >
      <h2 id={headingId} className="font-serif text-2xl font-bold">
        {title}
      </h2>
      <div className="mt-6 flex flex-col gap-6">{children}</div>
    </section>
  );
}
