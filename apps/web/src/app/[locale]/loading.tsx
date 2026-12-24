import { Container, Skeleton } from "@idcr/ui";
import { getTranslations } from "next-intl/server";

// Route-level loading boundary for `[locale]/` pages (ICR-32).
//
// Uses `@idcr/ui` primitives and semantic tokens only (`bg-background`,
// `Skeleton`'s `bg-muted`). Paired with the pre-Suspense route existence
// guard in `[locale]/layout.tsx` (`assertLocaleRouteExists`) so missing
// dynamic and unbuilt routes abort the SSR shell with a real HTTP 404
// before this `<Suspense>` boundary begins streaming.
export default async function Loading() {
  const t = await getTranslations("status");

  return (
    <main className="min-h-screen bg-background pt-32 pb-20">
      <Container>
        <div
          role="status"
          aria-busy="true"
          data-slot="page-loading"
          className="flex flex-col gap-10"
        >
          <span className="sr-only">{t("sr-loading")}</span>

          {/* Page header rhythm */}
          <div className="flex max-w-2xl flex-col gap-4">
            <Skeleton className="h-4 w-28" />
            <Skeleton className="h-10 w-3/4 max-w-lg" />
            <Skeleton className="h-5 w-full max-w-xl" />
            <Skeleton className="h-5 w-2/3 max-w-md" />
          </div>

          {/* Primary content block */}
          <Skeleton className="h-64 w-full rounded-xl" />

          {/* Secondary editorial grid */}
          <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {Array.from({ length: 3 }, (_, idx) => (
              <div key={idx} className="flex flex-col gap-3">
                <Skeleton className="h-44 w-full rounded-xl" />
                <Skeleton className="h-5 w-3/4" />
                <Skeleton className="h-4 w-full" />
              </div>
            ))}
          </div>
        </div>
      </Container>
    </main>
  );
}
