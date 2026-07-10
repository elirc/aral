import { createTRPCClient, httpBatchLink } from "@trpc/client";
import type { AppRouter } from "@aral/server/src/router";
import { kvGet } from "@/db/dao/kv";

/**
 * tRPC client — used ONLY during auth and sync (§4.1: no server cache layer).
 * Same-origin by default (vite dev proxy); VITE_API_URL for native/prod.
 */
export const API_URL: string = import.meta.env.VITE_API_URL ?? "";

export interface AuthTokens {
  accessToken: string;
  refreshToken: string;
}

export const trpc = createTRPCClient<AppRouter>({
  links: [
    httpBatchLink({
      url: `${API_URL}/trpc`,
      headers: async () => {
        const tokens = await kvGet<AuthTokens>("auth_tokens");
        return tokens ? { authorization: `Bearer ${tokens.accessToken}` } : {};
      },
    }),
  ],
});

export function bundleFileUrl(relativePath: string): string {
  return `${API_URL}/bundles/${relativePath}`;
}
