import Link from "next/link";

/**
 * Done Guarantee badge. The guarantee and support only cover jobs booked AND
 * paid in the Done app, so every placement says so.
 */
export function GuaranteeBadge({
  variant = "inline",
  covered,
}: {
  /** "inline": one-line pill. "panel": a short explainer box. */
  variant?: "inline" | "panel";
  /** true once this job has been paid through Done. */
  covered?: boolean;
}) {
  if (variant === "panel") {
    return (
      <div className="rounded-lg border border-green-200 bg-green-50 px-4 py-3 text-sm text-green-900">
        <p className="font-medium">
          <ShieldIcon /> {covered ? "Covered by the Done Guarantee" : "Protected by the Done Guarantee"}
        </p>
        <p className="mt-1 text-green-800">
          {covered
            ? "This job was paid through Done, so our guarantee and support apply."
            : "Pay for this job in the Done app to stay covered. Jobs paid in cash, by Venmo, Cash App, Zelle or any other way aren't covered."}{" "}
          <Link href="/guarantee" className="underline">
            How it works
          </Link>
        </p>
      </div>
    );
  }
  return (
    <Link
      href="/guarantee"
      className="inline-flex items-center gap-1 rounded-full bg-green-50 px-2.5 py-1 text-xs font-medium text-green-800 ring-1 ring-green-200 hover:bg-green-100"
    >
      <ShieldIcon /> {covered ? "Covered by the Done Guarantee" : "Done Guarantee when you pay in the app"}
    </Link>
  );
}

function ShieldIcon() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 20 20"
      fill="currentColor"
      className="inline-block h-3.5 w-3.5 align-[-2px]"
    >
      <path d="M10 1.5 3 4.2v5.1c0 4.4 3 8.2 7 9.2 4-1 7-4.8 7-9.2V4.2L10 1.5Zm3.4 6.3-4.2 4.6a.8.8 0 0 1-1.1 0L6.6 10.9a.8.8 0 1 1 1.1-1.1l.9.9 3.7-4a.8.8 0 1 1 1.1 1.1Z" />
    </svg>
  );
}
