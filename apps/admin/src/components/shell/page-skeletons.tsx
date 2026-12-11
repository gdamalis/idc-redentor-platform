import type { ReactNode } from "react";
import { Skeleton } from "@idcr/ui";

/**
 * Route `loading.tsx` placeholders (ICR-250). Server-safe: no hooks. Each one
 * is a polite status region so assistive tech announces the wait once; the
 * blocks themselves are decorative (`Skeleton` is `aria-hidden`). Auth,
 * no-access and not-found pages get none: they are fast and anonymous.
 */
interface SkeletonProps {
  /** Localised "Loading…" text, read by screen readers only. */
  readonly label: string;
}

function LoadingRegion({
  label,
  children,
}: SkeletonProps & { readonly children: ReactNode }) {
  return (
    <div
      role="status"
      aria-busy="true"
      className="flex flex-col gap-6"
      data-slot="page-skeleton"
    >
      <span className="sr-only">{label}</span>
      {children}
    </div>
  );
}

function HeaderSkeleton() {
  return (
    <div className="flex flex-col gap-2">
      <Skeleton className="h-7 w-56 max-w-full" />
      <Skeleton className="h-4 w-80 max-w-full" />
    </div>
  );
}

export function PageSkeleton({ label }: SkeletonProps) {
  return (
    <LoadingRegion label={label}>
      <HeaderSkeleton />
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {Array.from({ length: 3 }, (_, i) => (
          <Skeleton key={i} className="h-28" />
        ))}
      </div>
    </LoadingRegion>
  );
}

export function TablePageSkeleton({ label }: SkeletonProps) {
  return (
    <LoadingRegion label={label}>
      <HeaderSkeleton />
      <div className="flex flex-col gap-2 rounded-md border border-border p-4">
        <Skeleton className="h-5 w-full" />
        {Array.from({ length: 5 }, (_, i) => (
          <Skeleton key={i} className="h-10 w-full" />
        ))}
      </div>
    </LoadingRegion>
  );
}

export function ListPageSkeleton({
  label,
  variant = "rows",
}: SkeletonProps & { readonly variant?: "rows" | "grid" }) {
  return (
    <LoadingRegion label={label}>
      <HeaderSkeleton />
      <Skeleton className="h-9 w-full max-w-md" />
      {variant === "grid" ? (
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
          {Array.from({ length: 8 }, (_, i) => (
            <Skeleton key={i} className="aspect-square" />
          ))}
        </div>
      ) : (
        <div className="flex flex-col gap-2">
          {Array.from({ length: 6 }, (_, i) => (
            <Skeleton key={i} className="h-14 w-full" />
          ))}
        </div>
      )}
    </LoadingRegion>
  );
}

export function EditorPageSkeleton({ label }: SkeletonProps) {
  return (
    <LoadingRegion label={label}>
      <HeaderSkeleton />
      <div className="flex flex-col gap-4">
        {Array.from({ length: 4 }, (_, i) => (
          <div key={i} className="flex flex-col gap-2">
            <Skeleton className="h-4 w-32" />
            <Skeleton className="h-10 w-full" />
          </div>
        ))}
        <Skeleton className="h-48 w-full" />
      </div>
    </LoadingRegion>
  );
}
