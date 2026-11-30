import { json, preflight } from "@/lib/mobile-api";

/**
 * Public settings the iPhone apps need at launch: the Supabase project URL
 * and its anon (public) key — the same two values every visitor's browser
 * already receives in this site's JavaScript. Served here so the app repo
 * never has to hard-code them.
 */
export const dynamic = "force-dynamic";

export function GET() {
  return json({
    supabaseUrl: process.env.NEXT_PUBLIC_SUPABASE_URL ?? null,
    supabaseAnonKey: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? null,
    siteUrl: process.env.NEXT_PUBLIC_SITE_URL ?? null,
  });
}

export function OPTIONS() {
  return preflight();
}
