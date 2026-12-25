import { afterEach, describe, expect, it, vi } from "vitest";
import {
  ADMIN_RUNTIME_CACHE_PREFIX,
  clearAdminRuntimeCaches,
} from "./cache-cleanup";

describe("clearAdminRuntimeCaches", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("exports the idcr-admin-runtime- prefix", () => {
    expect(ADMIN_RUNTIME_CACHE_PREFIX).toBe("idcr-admin-runtime-");
  });

  it("deletes every idcr-admin-runtime-* cache while preserving precache and unrelated caches", async () => {
    const deleteMock = vi.fn().mockResolvedValue(true);
    const keysMock = vi
      .fn()
      .mockResolvedValue([
        "idcr-admin-runtime-v1",
        "idcr-admin-runtime-v2",
        "idcr-admin-precache-v1",
        "other-app-cache",
      ]);
    vi.stubGlobal("caches", { keys: keysMock, delete: deleteMock });

    const deletedCount = await clearAdminRuntimeCaches();

    expect(deletedCount).toBe(2);
    expect(deleteMock).toHaveBeenCalledTimes(2);
    expect(deleteMock).toHaveBeenCalledWith("idcr-admin-runtime-v1");
    expect(deleteMock).toHaveBeenCalledWith("idcr-admin-runtime-v2");
    expect(deleteMock).not.toHaveBeenCalledWith("idcr-admin-precache-v1");
    expect(deleteMock).not.toHaveBeenCalledWith("other-app-cache");
  });

  it("returns 0 safely when Cache Storage API is unavailable", async () => {
    vi.stubGlobal("caches", undefined);

    await expect(clearAdminRuntimeCaches()).resolves.toBe(0);
  });
});
