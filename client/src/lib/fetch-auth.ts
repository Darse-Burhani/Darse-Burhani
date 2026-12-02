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

    const nextInit: RequestInit = {
      ...init,
      headers,
      credentials: init?.credentials ?? "include",
    };

    const response = await nativeFetch(input, nextInit);

    if (response.status === 401 && !isAuthRoute) {
      const now = Date.now();
      if (now - lastUnauthorizedEventAt > 3000) {
        lastUnauthorizedEventAt = now;
        window.dispatchEvent(new CustomEvent("sis:unauthorized"));
      }
    }

    return response;
  };
}

installFetchAuthInterceptor();
