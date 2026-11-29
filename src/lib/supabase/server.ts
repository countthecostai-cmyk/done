import { createServerClient } from "@supabase/ssr";
import { createClient as createSupabaseClient } from "@supabase/supabase-js";
import { cookies, headers } from "next/headers";
import type { Database } from "@/lib/database.types";

function cookieClient(cookieStore: Awaited<ReturnType<typeof cookies>>) {
  return createServerClient<Database>(
    process.env.NEXT_PUBLIC_SUPABASE_URL ?? "",
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? "",
    {
      cookies: {
        getAll() {
          return cookieStore.getAll();
        },
        setAll(cookiesToSet) {
          try {
            cookiesToSet.forEach(({ name, value, options }) =>
              cookieStore.set(name, value, options)
            );
          } catch {
            // Called from a Server Component with no writable cookie jar
            // (middleware refreshes the session instead) — safe to ignore.
          }
        },
      },
    }
  );
}

type ServerClient = ReturnType<typeof cookieClient>;

/**
 * Client for the iPhone apps, which send the signed-in user's Supabase
 * access token as `Authorization: Bearer <jwt>` instead of a cookie. Every
 * query runs with that user's JWT, so RLS is exactly the same gate as for a
 * cookie session. `auth.getUser()` is pinned to the same token so existing
 * server actions ("who is calling?") work unchanged.
 */
function bearerClient(token: string): ServerClient {
  const client = createSupabaseClient<Database>(
    process.env.NEXT_PUBLIC_SUPABASE_URL ?? "",
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? "",
    {
      global: { headers: { Authorization: `Bearer ${token}` } },
      auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    }
  );
  const getUser = client.auth.getUser.bind(client.auth);
  client.auth.getUser = ((jwt?: string) => getUser(jwt ?? token)) as typeof client.auth.getUser;
  return client as unknown as ServerClient;
}

/**
 * Server client for Server Components / Server Actions / Route Handlers.
 * RLS-scoped to whichever user's session cookie is present — this is what
 * every task-status-changing server action should use, so the database's
 * own RLS policies are the real gate, not a role check in the action body.
 * Requests from the phone apps carry a bearer token instead (see above).
 */
export async function createClient(): Promise<ServerClient> {
  const hdrs = await headers();
  const auth = hdrs.get("authorization");
  if (auth && /^bearer\s+\S+/i.test(auth)) {
    return bearerClient(auth.replace(/^bearer\s+/i, "").trim());
  }
  return cookieClient(await cookies());
}
