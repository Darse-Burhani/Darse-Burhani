/**
 * Global fetch wrapper for same-origin `/api/...` requests.
 *
 * Ensures every direct `fetch("/api/...")` call (not just `api.ts`) sends
 * `credentials: "include"` and the stored `Authorization: Bearer <token>` header
 * when `sis_jwt_token` is present in `localStorage`.
 *
 * If a non-auth API call still returns 401, dispatches `sis:unauthorized` so
 * `SessionProvider` re-checks `/api/auth/session` and clears any stale local
 * session instead of leaving the UI stuck in a 401 loop.
 */

let installed = false;
let lastUnauthorizedEventAt = 0;

const GET_MICRO_CACHE_TTL_MS = 3_000;
const GET_MICRO_CACHE_MAX = 120;
const inflightGetMap = new Map<string, Promise<Response>>();
const getMicroCache = new Map<string, { response: Response; expiresAt: number }>();

export function invalidateGlobalApiCache(): void {
  getMicroCache.clear();
}

function getNormalizedUrl(input: RequestInfo | URL): string {
  if (typeof input === "string") return input;
  if (input instanceof URL) return input.toString();
  if (typeof Request !== "undefined" && input instanceof Request) return input.url;
  return "";
}

function isSameOriginApiUrl(input: RequestInfo | URL): { match: boolean; isAuthRoute: boolean } {
  if (typeof window === "undefined") return { match: false, isAuthRoute: false };
  let urlStr = "";
  if (typeof input === "string") {
    urlStr = input;
  } else if (input instanceof URL) {
    urlStr = input.toString();
  } else if (typeof Request !== "undefined" && input instanceof Request) {
    urlStr = input.url;
  }

  if (urlStr.startsWith("/api/")) {
    return { match: true, isAuthRoute: urlStr.startsWith("/api/auth/") };
  }

  try {
    const parsed = new URL(urlStr, window.location.origin);
    if (parsed.origin === window.location.origin && parsed.pathname.startsWith("/api/")) {
      return { match: true, isAuthRoute: parsed.pathname.startsWith("/api/auth/") };
    }
  } catch {
    // ignore invalid URLs
  }

  return { match: false, isAuthRoute: false };
}

export function installFetchAuthInterceptor(): void {
  if (installed || typeof window === "undefined" || typeof window.fetch !== "function") {
    return;
  }
  installed = true;

  const nativeFetch = window.fetch.bind(window);

  window.fetch = async (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
    const { match, isAuthRoute } = isSameOriginApiUrl(input);
    if (!match) {
      return nativeFetch(input, init);
    }

    const headers = new Headers(
      init?.headers ?? (typeof Request !== "undefined" && input instanceof Request ? input.headers : undefined)
    );

    if (!headers.has("Authorization")) {
      try {
        const token = localStorage.getItem("sis_jwt_token");
        if (token) {
          headers.set("Authorization", `Bearer ${token}`);
        }
      } catch {
        // ignore storage access errors
      }
    }

    const method = (
      init?.method ||
      (typeof Request !== "undefined" && input instanceof Request ? input.method : "GET")
    ).toUpperCase();

    // Any mutating API call clears the micro-cache so reads stay fresh
    if (method !== "GET" && method !== "HEAD") {
      getMicroCache.clear();
    }

    const rawUrl = getNormalizedUrl(input);
    const cachePolicy = init?.cache || (typeof Request !== "undefined" && input instanceof Request ? input.cache : undefined);
    const skipCache =
      method !== "GET" ||
      isAuthRoute ||
      Boolean(init?.signal) ||
      cachePolicy === "no-store" ||
      cachePolicy === "no-cache" ||
      headers.get("x-skip-cache") === "1" ||
      headers.get("cache-control") === "no-cache" ||
      rawUrl.includes("/stream") ||
      rawUrl.includes("/events");

    const cacheKey = !skipCache ? `${headers.get("Authorization") || "cookie"}:${rawUrl}` : "";

    if (cacheKey) {
      const cached = getMicroCache.get(cacheKey);
      if (cached && cached.expiresAt > Date.now()) {
        return cached.response.clone();
      }
      if (cached) {
        getMicroCache.delete(cacheKey);
      }

      const inflight = inflightGetMap.get(cacheKey);
      if (inflight) {
        const sharedRes = await inflight;
        return sharedRes.clone();
      }
    }

    const nextInit: RequestInit = {
      ...init,
      headers,
      credentials: init?.credentials ?? "include",
    };

    const exec = async (): Promise<Response> => {
      const response = await nativeFetch(input, nextInit);

      if (response.status === 401 && !isAuthRoute) {
        const now = Date.now();
        if (now - lastUnauthorizedEventAt > 3000) {
          lastUnauthorizedEventAt = now;
          window.dispatchEvent(new CustomEvent("sis:unauthorized"));
        }
      }

      if (cacheKey && response.ok && (response.headers.get("content-type") || "").includes("application/json")) {
        if (getMicroCache.size >= GET_MICRO_CACHE_MAX) {
          const oldestKey = getMicroCache.keys().next().value;
          if (oldestKey !== undefined) getMicroCache.delete(oldestKey);
        }
        getMicroCache.set(cacheKey, {
          response: response.clone(),
          expiresAt: Date.now() + GET_MICRO_CACHE_TTL_MS,
        });
      }

      return response;
    };

    if (cacheKey) {
      const promise = exec().finally(() => {
        inflightGetMap.delete(cacheKey);
      });
      inflightGetMap.set(cacheKey, promise);
      const res = await promise;
      return res.clone();
    }

    return exec();
  };
}

installFetchAuthInterceptor();
