import { readFileSync } from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { describe, expect, it, vi } from "vitest";

const SW_FILE = path.resolve(__dirname, "../../../public/sw.js");
const ORIGIN = "https://admin.example.test";

interface FakeResponse {
  readonly ok: boolean;
  readonly status: number;
  readonly type: ResponseType;
  readonly headers: Headers;
  readonly bodyText: string;
  clone(): FakeResponse;
  text(): Promise<string>;
}

function makeFakeResponse(
  bodyText: string,
  options: {
    status?: number;
    type?: ResponseType;
    headers?: Record<string, string>;
  } = {},
): FakeResponse {
  const status = options.status ?? 200;
  const type = options.type ?? "basic";
  const headers = new Headers(options.headers);
  const res: FakeResponse = {
    ok: status >= 200 && status < 300,
    status,
    type,
    headers,
    bodyText,
    clone: () =>
      makeFakeResponse(bodyText, {
        status,
        type,
        headers: Object.fromEntries(headers.entries()),
      }),
    text: async () => bodyText,
  };
  return res;
}

interface FakeRequest {
  readonly url: string;
  readonly method: string;
  readonly mode: string;
  readonly referrer: string;
  readonly headers: Headers;
  readonly credentials?: string;
  readonly cache?: string;
}

function makeFakeRequest(
  input: string,
  init: {
    method?: string;
    mode?: string;
    referrer?: string;
    headers?: Record<string, string>;
    credentials?: string;
    cache?: string;
  } = {},
): FakeRequest {
  const fullUrl = input.startsWith("http") ? input : `${ORIGIN}${input}`;
  return {
    url: fullUrl,
    method: init.method ?? "GET",
    mode: init.mode ?? "cors",
    referrer: init.referrer ?? "",
    headers: new Headers(init.headers),
    credentials: init.credentials,
    cache: init.cache,
  };
}

function createFakeCacheStorage(
  initial: Record<string, Record<string, FakeResponse>> = {},
) {
  const stores = new Map<string, Map<string, FakeResponse>>();
  for (const [cacheName, entries] of Object.entries(initial)) {
    stores.set(cacheName, new Map(Object.entries(entries)));
  }

  const normalizeKey = (request: string | FakeRequest): string => {
    const raw = typeof request === "string" ? request : request.url;
    return raw.startsWith("http")
      ? new URL(raw).pathname + new URL(raw).search
      : raw;
  };

  const getStore = (cacheName: string) => {
    let store = stores.get(cacheName);
    if (!store) {
      store = new Map();
      stores.set(cacheName, store);
    }
    return store;
  };

  const open = vi.fn(async (cacheName: string) => {
    const store = getStore(cacheName);
    return {
      put: vi.fn(
        async (request: string | FakeRequest, response: FakeResponse) => {
          store.set(normalizeKey(request), response);
        },
      ),
      match: vi.fn(async (request: string | FakeRequest) => {
        return store.get(normalizeKey(request));
      }),
    };
  });

  const match = vi.fn(async (request: string | FakeRequest) => {
    const key = normalizeKey(request);
    for (const store of stores.values()) {
      const hit = store.get(key);
      if (hit) return hit;
    }
    return undefined;
  });

  const keys = vi.fn(async () => Array.from(stores.keys()));
  const del = vi.fn(async (cacheName: string) => stores.delete(cacheName));

  return {
    api: { open, match, keys, delete: del },
    stores,
  };
}

function loadServiceWorker(
  options: {
    initialCaches?: Record<string, Record<string, FakeResponse>>;
    fetchImpl?: (
      input: string | FakeRequest,
      init?: Record<string, unknown>,
    ) => Promise<FakeResponse>;
  } = {},
) {
  const listeners = new Map<string, Array<(event: unknown) => void>>();
  const cacheStorage = createFakeCacheStorage(options.initialCaches);
  const skipWaiting = vi.fn(async () => undefined);
  const claim = vi.fn(async () => undefined);
  const fetchMock = vi.fn(
    options.fetchImpl ??
      (async (input: string | FakeRequest) => {
        const url = typeof input === "string" ? input : input.url;
        return makeFakeResponse(`body:${url}`, {
          headers: { "content-type": "application/octet-stream" },
        });
      }),
  );

  const RequestCtor = function (
    input: string | FakeRequest,
    init?: Record<string, unknown>,
  ) {
    const raw = typeof input === "string" ? input : input.url;
    return makeFakeRequest(raw, {
      credentials: init?.credentials as string | undefined,
      cache: init?.cache as string | undefined,
    });
  };

  const scope: Record<string, unknown> = {
    location: { origin: ORIGIN },
    caches: cacheStorage.api,
    fetch: fetchMock,
    Request: RequestCtor,
    URL,
    Headers,
    skipWaiting,
    clients: { claim },
    addEventListener(type: string, listener: (event: unknown) => void) {
      const list = listeners.get(type) ?? [];
      list.push(listener);
      listeners.set(type, list);
    },
  };
  scope.self = scope;

  const source = readFileSync(SW_FILE, "utf8");
  vm.runInNewContext(source, scope, { filename: SW_FILE });

  async function dispatchLifecycle(type: "install" | "activate") {
    const promises: Array<Promise<unknown>> = [];
    const event = {
      waitUntil: (promise: Promise<unknown>) => {
        promises.push(promise);
      },
    };
    for (const listener of listeners.get(type) ?? []) {
      listener(event);
    }
    await Promise.all(promises);
  }

  async function dispatchFetch(request: FakeRequest): Promise<{
    handled: boolean;
    response: FakeResponse | undefined;
  }> {
    let responsePromise: Promise<FakeResponse> | undefined;
    const event = {
      request,
      respondWith: (promise: Promise<FakeResponse> | FakeResponse) => {
        responsePromise = Promise.resolve(promise);
      },
    };
    for (const listener of listeners.get("fetch") ?? []) {
      listener(event);
    }
    if (!responsePromise) {
      return { handled: false, response: undefined };
    }
    return { handled: true, response: await responsePromise };
  }

  return {
    cacheStorage,
    fetchMock,
    skipWaiting,
    claim,
    dispatchLifecycle,
    dispatchFetch,
  };
}

describe("public/sw.js (PII-safe service worker)", () => {
  it("precaches bilingual offline routes, retry script, and all 5 public icons with credentials omit on install", async () => {
    const sw = loadServiceWorker();
    await sw.dispatchLifecycle("install");

    expect(sw.skipWaiting).toHaveBeenCalledTimes(1);

    const precache = sw.cacheStorage.stores.get("idcr-admin-precache-v1");
    expect(precache).toBeDefined();

    const expectedPaths = [
      "/offline/es-AR",
      "/offline/en-US",
      "/offline-retry.js",
      "/assets/img/icon-192.png",
      "/assets/img/icon-512.png",
      "/assets/img/icon-192-maskable.png",
      "/assets/img/icon-512-maskable.png",
      "/assets/img/apple-touch-icon.png",
    ];
    for (const assetPath of expectedPaths) {
      expect(precache?.has(assetPath)).toBe(true);
    }

    expect(sw.fetchMock).toHaveBeenCalledTimes(expectedPaths.length);
    for (const [arg] of sw.fetchMock.mock.calls) {
      const req = arg as FakeRequest;
      expect(req.credentials).toBe("omit");
      expect(req.cache).toBe("reload");
    }
  });

  it("purges stale idcr-admin-* caches on activate while keeping current and unrelated caches", async () => {
    const sw = loadServiceWorker({
      initialCaches: {
        "idcr-admin-precache-v0": { "/offline/es-AR": makeFakeResponse("old") },
        "idcr-admin-runtime-v0": {
          "/_next/static/old.js": makeFakeResponse("old"),
        },
        "idcr-admin-precache-v1": { "/offline/es-AR": makeFakeResponse("cur") },
        "idcr-admin-runtime-v1": {
          "/_next/static/cur.js": makeFakeResponse("cur"),
        },
        "third-party-cache": { "/foo": makeFakeResponse("keep") },
      },
    });

    await sw.dispatchLifecycle("activate");

    expect(sw.claim).toHaveBeenCalledTimes(1);
    expect(sw.cacheStorage.stores.has("idcr-admin-precache-v0")).toBe(false);
    expect(sw.cacheStorage.stores.has("idcr-admin-runtime-v0")).toBe(false);
    expect(sw.cacheStorage.stores.has("idcr-admin-precache-v1")).toBe(true);
    expect(sw.cacheStorage.stores.has("idcr-admin-runtime-v1")).toBe(true);
    expect(sw.cacheStorage.stores.has("third-party-cache")).toBe(true);
  });

  it("never intercepts non-GET, cross-origin, /api/*, RSC/Router/Action, /sw.js, /manifest.webmanifest, or Authorization/Range requests", async () => {
    const sw = loadServiceWorker();

    const bypassedRequests = [
      makeFakeRequest("/_next/static/chunks/app.js", { method: "POST" }),
      makeFakeRequest("/api/auth/session", { method: "DELETE" }),
      makeFakeRequest("https://identitytoolkit.googleapis.com/v1/accounts"),
      makeFakeRequest("https://abc.public.blob.vercel-storage.com/photo.jpg"),
      makeFakeRequest("/api"),
      makeFakeRequest("/api/people"),
      makeFakeRequest("/api/auth/session"),
      makeFakeRequest("/es-AR/people", { headers: { RSC: "1" } }),
      makeFakeRequest("/es-AR/people", {
        headers: { "Next-Router-State-Tree": "%5B%5D" },
      }),
      makeFakeRequest("/es-AR/people", {
        headers: { "Next-Router-Prefetch": "1" },
      }),
      makeFakeRequest("/es-AR/people", { headers: { "Next-Action": "act-1" } }),
      makeFakeRequest("/es-AR/people?_rsc=12345"),
      makeFakeRequest("/_next/static/chunks/app.js?_rsc=abc"),
      makeFakeRequest("/sw.js"),
      makeFakeRequest("/manifest.webmanifest"),
      makeFakeRequest("/_next/static/chunks/app.js", {
        headers: { Authorization: "Bearer secret" },
      }),
      makeFakeRequest("/assets/img/icon-192.png", {
        headers: { Range: "bytes=0-100" },
      }),
    ];

    for (const req of bypassedRequests) {
      const result = await sw.dispatchFetch(req);
      expect(
        result.handled,
        `expected bypass for ${req.method} ${req.url}`,
      ).toBe(false);
    }
    expect(sw.cacheStorage.stores.size).toBe(0);
  });

  it("handles online document navigations network-first without ever writing HTML to Cache Storage", async () => {
    const liveHtml = makeFakeResponse(
      "<html><body>Secret congregant PII</body></html>",
      {
        headers: { "content-type": "text/html; charset=utf-8" },
      },
    );
    const sw = loadServiceWorker({
      fetchImpl: async () => liveHtml,
    });

    const result = await sw.dispatchFetch(
      makeFakeRequest("/es-AR/people", { mode: "navigate" }),
    );

    expect(result.handled).toBe(true);
    expect(await result.response?.text()).toBe(
      "<html><body>Secret congregant PII</body></html>",
    );
    expect(sw.cacheStorage.stores.size).toBe(0);
  });

  it("falls back to locale-matched precached offline HTML when a navigation fails offline", async () => {
    const sw = loadServiceWorker({
      initialCaches: {
        "idcr-admin-precache-v1": {
          "/offline/es-AR": makeFakeResponse(
            '<html lang="es-AR">Sin conexión</html>',
          ),
          "/offline/en-US": makeFakeResponse(
            '<html lang="en-US">Offline</html>',
          ),
        },
      },
      fetchImpl: async () => {
        throw new TypeError("Failed to fetch");
      },
    });

    const esRes = await sw.dispatchFetch(
      makeFakeRequest("/es-AR/people", { mode: "navigate" }),
    );
    expect(await esRes.response?.text()).toContain('lang="es-AR"');

    const enRes = await sw.dispatchFetch(
      makeFakeRequest("/en-US/roles", { mode: "navigate" }),
    );
    expect(await enRes.response?.text()).toContain('lang="en-US"');

    const bareWithEnReferrer = await sw.dispatchFetch(
      makeFakeRequest("/", {
        mode: "navigate",
        referrer: `${ORIGIN}/en-US/login`,
      }),
    );
    expect(await bareWithEnReferrer.response?.text()).toContain('lang="en-US"');

    const bareDefault = await sw.dispatchFetch(
      makeFakeRequest("/", { mode: "navigate" }),
    );
    expect(await bareDefault.response?.text()).toContain('lang="es-AR"');
  });

  it("serves precached /offline-retry.js from precache while offline", async () => {
    const sw = loadServiceWorker({
      initialCaches: {
        "idcr-admin-precache-v1": {
          "/offline-retry.js": makeFakeResponse("window.location.reload()"),
        },
      },
      fetchImpl: async () => {
        throw new TypeError("offline");
      },
    });

    const result = await sw.dispatchFetch(makeFakeRequest("/offline-retry.js"));
    expect(result.handled).toBe(true);
    expect(await result.response?.text()).toBe("window.location.reload()");
  });

  it("runtime-caches only 200 basic non-private non-HTML/non-RSC responses under /_next/static/ and /assets/", async () => {
    const sw = loadServiceWorker({
      fetchImpl: async (input) => {
        const pathname = new URL(typeof input === "string" ? input : input.url)
          .pathname;
        if (pathname === "/_next/static/chunks/main.js") {
          return makeFakeResponse("console.log('ok')", {
            headers: {
              "content-type": "application/javascript; charset=utf-8",
              "cache-control": "public, max-age=31536000, immutable",
            },
          });
        }
        if (pathname === "/assets/img/logo.png") {
          return makeFakeResponse("png-bytes", {
            headers: { "content-type": "image/png" },
          });
        }
        if (pathname === "/_next/static/private.js") {
          return makeFakeResponse("secret", {
            headers: {
              "content-type": "application/javascript",
              "cache-control": "private, max-age=60",
            },
          });
        }
        if (pathname === "/_next/static/no-store.js") {
          return makeFakeResponse("secret", {
            headers: {
              "content-type": "application/javascript",
              "cache-control": "no-store",
            },
          });
        }
        if (pathname === "/_next/static/html-error.js") {
          return makeFakeResponse("<html>login</html>", {
            headers: { "content-type": "text/html; charset=utf-8" },
          });
        }
        if (pathname === "/_next/static/rsc-payload") {
          return makeFakeResponse("0:{}", {
            headers: { "content-type": "text/x-component" },
          });
        }
        if (pathname === "/_next/static/opaque.js") {
          return makeFakeResponse("", { type: "opaque", status: 200 });
        }
        return makeFakeResponse("not found", { status: 404 });
      },
    });

    // Allowed static assets enter idcr-admin-runtime-v1
    const jsRes = await sw.dispatchFetch(
      makeFakeRequest("/_next/static/chunks/main.js"),
    );
    expect(jsRes.handled).toBe(true);
    expect(await jsRes.response?.text()).toBe("console.log('ok')");

    const imgRes = await sw.dispatchFetch(
      makeFakeRequest("/assets/img/logo.png"),
    );
    expect(imgRes.handled).toBe(true);

    // Rejected responses are returned to the caller but NEVER stored in runtime cache
    await sw.dispatchFetch(makeFakeRequest("/_next/static/private.js"));
    await sw.dispatchFetch(makeFakeRequest("/_next/static/no-store.js"));
    await sw.dispatchFetch(makeFakeRequest("/_next/static/html-error.js"));
    await sw.dispatchFetch(makeFakeRequest("/_next/static/rsc-payload"));
    await sw.dispatchFetch(makeFakeRequest("/_next/static/opaque.js"));
    await sw.dispatchFetch(makeFakeRequest("/_next/static/missing.js"));

    const runtimeCache = sw.cacheStorage.stores.get("idcr-admin-runtime-v1");
    expect(Array.from(runtimeCache?.keys() ?? [])).toEqual([
      "/_next/static/chunks/main.js",
      "/assets/img/logo.png",
    ]);

    // Subsequent request for a cached asset serves from cache without hitting network
    const callsBefore = sw.fetchMock.mock.calls.length;
    const cachedHit = await sw.dispatchFetch(
      makeFakeRequest("/_next/static/chunks/main.js"),
    );
    expect(await cachedHit.response?.text()).toBe("console.log('ok')");
    expect(sw.fetchMock.mock.calls.length).toBe(callsBefore);
  });
});
