import Link from "next/link";
import { Mark } from "@/components/brand/Mark";
import { Wordmark } from "@/components/brand/Wordmark";
import { createClient } from "@/lib/supabase/server";
import { signOut } from "@/app/auth/actions";
import { NotificationBell } from "@/components/NotificationBell";
import type { NotificationRow, Profile } from "@/lib/database.types";

const DOER_APP_URL = process.env.NEXT_PUBLIC_DOER_APP_URL;
// Preview builds may not have Supabase configured: show the signed-out nav
// instead of crashing every page.
const SUPABASE_CONFIGURED = Boolean(
  process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
);

const menuLink = "block rounded-lg px-3 py-2 text-sm text-neutral-700 hover:bg-neutral-50 hover:text-ink";

export async function Nav() {
  let user: { id: string } | null = null;
  let profile: Profile | null = null;
  let notifications: NotificationRow[] = [];
  if (SUPABASE_CONFIGURED) {
    const supabase = await createClient();
    const { data } = await supabase.auth.getUser();
    user = data.user;
    if (user) {
      const [{ data: profileData }, { data: notificationData }] = await Promise.all([
        supabase.from("profiles").select("*").eq("id", user.id).maybeSingle(),
        supabase
          .from("notifications")
          .select("*")
          .eq("user_id", user.id)
          .order("created_at", { ascending: false })
          .limit(20),
      ]);
      profile = profileData as Profile | null;
      notifications = (notificationData as NotificationRow[]) ?? [];
    }
  }

  return (
    <header className="sticky top-0 z-40 border-b border-neutral-200 bg-white/90 backdrop-blur">
      <nav className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-4 px-6">
        <Link href="/" className="flex items-center gap-2" aria-label="Done home">
          <Mark variant="done" className="h-8 w-8 shrink-0" />
          <Wordmark variant="done" className="text-[26px] leading-none" />
        </Link>
        <div className="flex items-center gap-2 text-sm sm:gap-3">
          {user ? (
            <>
              <Link
                href="/dashboard"
                className="hidden rounded-lg px-3 py-2 text-neutral-600 hover:text-ink sm:block"
              >
                My tasks
              </Link>
              <NotificationBell userId={user.id} initialNotifications={notifications} />
              <Link
                href="/request/new"
                className="rounded-xl bg-cobalt px-4 py-2 font-semibold text-white transition-colors hover:bg-cobalt-dark"
              >
                Get it done
              </Link>
              <details className="group relative">
                <summary
                  className="flex h-9 w-9 cursor-pointer list-none items-center justify-center rounded-full border border-neutral-200 text-neutral-700 hover:border-neutral-300 [&::-webkit-details-marker]:hidden"
                  aria-label="Account menu"
                >
                  <svg viewBox="0 0 20 20" className="h-4 w-4" aria-hidden="true">
                    <path fill="currentColor" d="M3 5h14v1.5H3zM3 9.25h14v1.5H3zM3 13.5h14V15H3z" />
                  </svg>
                </summary>
                <div className="absolute right-0 mt-2 w-56 rounded-xl border border-neutral-200 bg-white p-1.5 shadow-lg">
                  {profile?.full_name && (
                    <p className="truncate px-3 pb-1.5 pt-2 text-xs text-neutral-500">{profile.full_name}</p>
                  )}
                  <Link href="/dashboard" className={menuLink}>My tasks</Link>
                  <Link href="/receipts" className={menuLink}>Receipts</Link>
                  <Link href="/plus" className={menuLink}>Done Plus</Link>
                  <Link href="/support" className={menuLink}>Support</Link>
                  {!profile?.is_doer && DOER_APP_URL && (
                    <a href={DOER_APP_URL} className={menuLink} target="_blank" rel="noopener noreferrer">
                      Become a Doer
                    </a>
                  )}
                  <form action={signOut} className="mt-1 border-t border-neutral-100 pt-1">
                    <button className={`${menuLink} w-full text-left`}>Sign out</button>
                  </form>
                </div>
              </details>
            </>
          ) : (
            <>
              <Link href="/sign-in" className="rounded-lg px-3 py-2 text-neutral-600 hover:text-ink">
                Sign in
              </Link>
              <Link
                href="/sign-up"
                className="rounded-xl bg-cobalt px-4 py-2 font-semibold text-white transition-colors hover:bg-cobalt-dark"
              >
                Get started
              </Link>
            </>
          )}
        </div>
      </nav>
    </header>
  );
}
