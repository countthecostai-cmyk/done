import Link from "next/link";
import { Mark } from "@/components/brand/Mark";
import { Wordmark } from "@/components/brand/Wordmark";

// Site-wide footer: a few plain columns, the way Airbnb or Thumbtack close a
// page. Only links to pages that exist.
export function SiteFooter() {
  const doerUrl = (process.env.NEXT_PUBLIC_DOER_APP_URL ?? "https://doer.done-usa.com").replace(/\/$/, "");
  const link = "text-neutral-600 transition-colors hover:text-ink";
  return (
    <footer className="mt-24 border-t border-neutral-200 bg-white">
      <div className="mx-auto grid max-w-6xl gap-10 px-6 py-14 sm:grid-cols-2 md:grid-cols-4">
        <div>
          <Link href="/" className="flex items-center gap-2" aria-label="Done home">
            <Mark variant="done" className="h-7 w-7 shrink-0" />
            <Wordmark variant="done" className="text-[22px] leading-none" />
          </Link>
          <p className="mt-3 max-w-[16rem] text-sm text-neutral-500">
            Need something done? There&apos;s a Doer for that.
          </p>
        </div>
        <nav aria-label="For customers" className="text-sm">
          <p className="font-semibold text-ink">For customers</p>
          <ul className="mt-3 space-y-2.5">
            <li><Link href="/request/new" className={link}>Get it done</Link></li>
            <li><Link href="/#how-heading" className={link}>How it works</Link></li>
            <li><Link href="/plus" className={link}>Done Plus</Link></li>
            <li><Link href="/dashboard" className={link}>My tasks</Link></li>
          </ul>
        </nav>
        <nav aria-label="For Doers" className="text-sm">
          <p className="font-semibold text-ink">For Doers</p>
          <ul className="mt-3 space-y-2.5">
            <li><a href={doerUrl} className={link}>Become a Doer</a></li>
            <li><a href={`${doerUrl}/sign-in`} className={link}>Doer sign in</a></li>
          </ul>
        </nav>
        <nav aria-label="Help" className="text-sm">
          <p className="font-semibold text-ink">Help</p>
          <ul className="mt-3 space-y-2.5">
            <li><Link href="/support" className={link}>Support</Link></li>
            <li><Link href="/receipts" className={link}>Receipts</Link></li>
          </ul>
        </nav>
      </div>
      <div className="border-t border-neutral-200">
        <div className="mx-auto flex max-w-6xl flex-col gap-2 px-6 py-6 text-xs text-neutral-500 sm:flex-row sm:items-center sm:justify-between">
          <p>
            © {new Date().getFullYear()} Done. All rights reserved.{" "}
            <Link href="/terms" className="underline-offset-2 hover:text-ink hover:underline">Terms of Service</Link>
            {" · "}
            <Link href="/doer-agreement" className="underline-offset-2 hover:text-ink hover:underline">Doer Agreement</Link>
          </p>
          <p>Secure payments by Stripe</p>
        </div>
      </div>
    </footer>
  );
}
