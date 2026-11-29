import Link from "next/link";

/** Site-wide links to the legal pages. */
export function LegalFooter() {
  return (
    <footer className="mt-16 border-t border-neutral-200 px-6 py-6 text-xs text-neutral-500">
      <nav aria-label="Legal" className="mx-auto flex max-w-5xl flex-wrap gap-x-4 gap-y-1">
        <span>© Done</span>
        <Link href="/terms" className="hover:underline">
          Terms of Service
        </Link>
        <Link href="/doer-agreement" className="hover:underline">
          Doer Agreement
        </Link>
      </nav>
    </footer>
  );
}
