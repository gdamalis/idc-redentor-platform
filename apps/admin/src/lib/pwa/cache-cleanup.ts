export const ADMIN_RUNTIME_CACHE_PREFIX = "idcr-admin-runtime-";

/**
 * Deletes every app-owned runtime Cache Storage bucket (`idcr-admin-runtime-*`)
 * while preserving `idcr-admin-precache-*` (which stores strictly public
 * unauthenticated offline shell assets) and any third-party caches.
 */
export async function clearAdminRuntimeCaches(): Promise<number> {
  if (typeof caches === "undefined") {
    return 0;
  }

  const keys = await caches.keys();
  const runtimeKeys = keys.filter((key) =>
    key.startsWith(ADMIN_RUNTIME_CACHE_PREFIX),
  );
  const results = await Promise.all(
    runtimeKeys.map((key) => caches.delete(key)),
  );
  return results.filter(Boolean).length;
}
