export interface CatalogEnvLike {
  readonly VERCEL_ENV?: string;
  readonly VERCEL_TARGET_ENV?: string;
}

/**
 * The live design-system catalog is an internal reference page: available on previews, staging
 * and local runs, never on production. Staging reports `VERCEL_ENV=preview`, so both variables
 * are checked. See docs/architecture/design-system.md (live catalog).
 */
export function isDesignSystemCatalogEnabled(
  env: CatalogEnvLike = process.env,
): boolean {
  return (
    env.VERCEL_ENV !== "production" && env.VERCEL_TARGET_ENV !== "production"
  );
}
