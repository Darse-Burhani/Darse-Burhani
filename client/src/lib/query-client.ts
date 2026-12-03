import { QueryClient } from "@tanstack/react-query";

/**
 * Shared TanStack Query client for client-side Stale-While-Revalidate caching.
 * Keeps read-heavy portal views instant on repeat visits while still refreshing silently.
 */
export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 60 * 1000, // 1 minute before background revalidation
      gcTime: 10 * 60 * 1000, // Keep inactive cache in memory for 10 minutes
      refetchOnWindowFocus: false,
      retry: 1,
    },
  },
});

/**
 * Standard JSON fetcher for TanStack Query hooks.
 */
export async function fetchApiJson<T = any>(url: string): Promise<T> {
  const res = await fetch(url);
  const json = await res.json().catch(() => null);
  if (!res.ok) {
    throw new Error(json?.error || `Request failed (${res.status})`);
  }
  return json as T;
}
