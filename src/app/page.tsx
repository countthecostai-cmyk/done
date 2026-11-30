import Link from "next/link";
import { getAvailableDoerCount } from "@/lib/doer-public";
import { HERO_PHOTO, SHOWCASE_TILES, unsplashUrl } from "@/lib/showcase";
import { TaskSearch } from "@/components/home/TaskSearch";

export const revalidate = 60; // the available-Doers count refreshes every minute

const TRUST = [
  {
    title: "Done Guarantee",
    body: "Your Doer is only paid once the job is done.",
    icon: "M10 1.5l7 2.6v5.1c0 4.3-2.9 7.9-7 9.3-4.1-1.4-7-5-7-9.3V4.1zm-1 11.2l5-5-1.1-1.1L9 10.5 7.1 8.6 6 9.7z",
  },
  {
    title: "Verified Doers",
    body: "Look for the badge: ID checked and background check clear.",
    icon: "M10 1l2.2 1.6 2.7-.2.9 2.6 2.3 1.4-.8 2.6.8 2.6-2.3 1.4-.9 2.6-2.7-.2L10 19l-2.2-1.6-2.7.2-.9-2.6-2.3-1.4.8-2.6-.8-2.6 2.3-1.4.9-2.6 2.7.2z",
  },
  {
    title: "Secure payment",
    body: "Cards are handled by Stripe, so we never see your card number.",
    icon: "M5 8V6a5 5 0 0110 0v2h1.5v10h-13V8zm1.5 0h7V6a3.5 3.5 0 00-7 0z",
  },
];

const STEPS = [
  ["Tell us what you need", "Pick a task and see the price before you book."],
  ["A local Doer takes it", "Follow along live, from on the way to done."],
  ["Pay when it's done", "Rate your Doer and tip if you like."],
];

export default async function Home() {
  const available = await getAvailableDoerCount();
  const doerAppUrl = process.env.NEXT_PUBLIC_DOER_APP_URL ?? "https://doer.done-usa.com";

  return (
    <div>
      {/* Hero: one job — tell us what you need done. */}
      <section className="mx-auto grid max-w-6xl items-center gap-12 px-6 pb-20 pt-12 md:grid-cols-[1.1fr_1fr] md:pt-24">
        <div>
          <h1 className="text-[2.6rem] font-semibold leading-[1.05] tracking-[-0.03em] text-ink md:text-6xl">
            Need something done?
          </h1>
          <p className="mt-5 max-w-md text-lg leading-relaxed text-neutral-600">
            Trusted local help for moving, cleaning, yard work, errands and more.
          </p>
          <div className="mt-8 max-w-xl">
            <TaskSearch />
          </div>
          {available !== null && available > 0 && (
            <p className="mt-6 flex items-center gap-2 text-sm text-neutral-500">
              <span className="inline-block h-2 w-2 rounded-full bg-cobalt" aria-hidden="true" />
              {available} {available === 1 ? "Doer" : "Doers"} available now
            </p>
          )}
        </div>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={unsplashUrl(HERO_PHOTO.photo, 1200)}
          alt={HERO_PHOTO.alt}
          className="hidden aspect-square w-full rounded-3xl object-cover md:block"
          fetchPriority="high"
        />
      </section>

      {/* Trust */}
      <section className="mx-auto max-w-6xl px-6">
        <ul className="grid gap-8 rounded-3xl bg-neutral-50 px-8 py-10 md:grid-cols-3">
          {TRUST.map((item) => (
            <li key={item.title} className="flex gap-3">
              <svg viewBox="0 0 20 20" className="mt-0.5 h-5 w-5 shrink-0 text-cobalt" aria-hidden="true">
                <path fill="currentColor" d={item.icon} />
              </svg>
              <div>
                <p className="text-base font-semibold text-ink">{item.title}</p>
                <p className="mt-1 text-sm text-neutral-600">{item.body}</p>
              </div>
            </li>
          ))}
        </ul>
      </section>

      {/* Popular tasks */}
      <section className="mx-auto max-w-6xl px-6 pt-20" aria-labelledby="popular-heading">
        <h2 id="popular-heading" className="text-3xl font-semibold tracking-tight text-ink">
          Popular tasks
        </h2>
        <ul className="mt-6 grid grid-cols-2 gap-x-4 gap-y-6 md:grid-cols-3">
          {SHOWCASE_TILES.map((tile) => (
            <li key={tile.taskTypeSlug}>
              <Link
                href={`/request/new?type=${tile.taskTypeSlug}`}
                className="group block rounded-xl focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-cobalt/30"
              >
                <div className="overflow-hidden rounded-xl bg-neutral-100">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={unsplashUrl(tile.photo, 640)}
                    alt={tile.alt}
                    loading="lazy"
                    className="aspect-[4/3] w-full object-cover transition-opacity duration-200 group-hover:opacity-90"
                  />
                </div>
                <p className="mt-2.5 text-base font-semibold text-ink">{tile.label}</p>
                <p className="text-sm text-neutral-500">{tile.blurb}</p>
              </Link>
            </li>
          ))}
        </ul>
      </section>

      {/* How it works */}
      <section aria-labelledby="how-heading">
        <div className="mx-auto max-w-6xl px-6 pt-20">
          <h2 id="how-heading" className="scroll-mt-24 text-3xl font-semibold tracking-tight text-ink">
            How it works
          </h2>
          <ol className="mt-6 grid gap-8 md:grid-cols-3">
            {STEPS.map(([title, body], i) => (
              <li key={title}>
                <p className="flex h-8 w-8 items-center justify-center rounded-full bg-ink text-sm font-semibold text-white">
                  {i + 1}
                </p>
                <p className="mt-4 text-base font-semibold text-ink">{title}</p>
                <p className="mt-1 text-sm text-neutral-600">{body}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      {/* Doer line */}
      <section className="mx-auto mt-20 max-w-6xl px-6">
        <div className="flex flex-col items-start justify-between gap-6 rounded-3xl bg-ink px-8 py-10 text-white sm:flex-row sm:items-center">
        <div>
          <p className="text-2xl font-semibold tracking-tight">Earn on your schedule.</p>
          <p className="mt-1 text-base text-white/70">Pick up local jobs as a Doer and get paid when they&apos;re done.</p>
        </div>
        <a
          href={doerAppUrl}
          className="rounded-xl bg-white px-5 py-3 text-sm font-semibold text-ink transition-colors hover:bg-neutral-100"
        >
          Become a Doer
        </a>
        </div>
      </section>
    </div>
  );
}
