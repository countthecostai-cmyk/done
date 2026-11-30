import Link from "next/link";
import { getAvailableDoerCount } from "@/lib/doer-public";
import { HERO_PHOTO, SHOWCASE_TILES, unsplashUrl } from "@/lib/showcase";
import { TaskSearch } from "@/components/home/TaskSearch";

export const revalidate = 60; // the available-Doers count refreshes every minute

const TRUST = [
  {
    title: "Verified Doers",
    body: "Look for the badge: ID checked and background check clear.",
    icon: "M10 1l2.2 1.6 2.7-.2.9 2.6 2.3 1.4-.8 2.6.8 2.6-2.3 1.4-.9 2.6-2.7-.2L10 19l-2.2-1.6-2.7.2-.9-2.6-2.3-1.4.8-2.6-.8-2.6 2.3-1.4.9-2.6 2.7.2z",
  },
  {
    title: "Real ratings",
    body: "Only people who booked and finished a job can rate.",
    icon: "M10 1.5l2.6 5.3 5.9.9-4.3 4.1 1 5.8L10 14.9l-5.2 2.7 1-5.8L1.5 7.7l5.9-.9z",
  },
  {
    title: "Pay when it's done",
    body: "You see the price first. Your Doer is paid once the job is done.",
    icon: "M10 1.5l7 2.6v5.1c0 4.3-2.9 7.9-7 9.3-4.1-1.4-7-5-7-9.3V4.1z",
  },
];

const STEPS = [
  ["Tell us what you need", "Pick a task and see the price before you book."],
  ["A local Doer takes it", "Follow along live, from on the way to done."],
  ["Pay when it's done", "Rate your Doer and tip if you like."],
];

export default async function Home() {
  const available = await getAvailableDoerCount();
  const doerAppUrl = process.env.NEXT_PUBLIC_DOER_APP_URL ?? "#";

  return (
    <div>
      {/* Hero: one job — tell us what you need done. */}
      <section className="mx-auto grid max-w-6xl items-center gap-12 px-6 pb-16 pt-12 md:grid-cols-[1.1fr_1fr] md:pt-20">
        <div>
          <h1 className="text-4xl font-semibold leading-[1.1] tracking-tight text-ink md:text-5xl">
            Need something done?
          </h1>
          <p className="mt-4 max-w-md text-base text-neutral-600">
            Book a trusted local Doer for moving, cleaning, yard work, errands and more.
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
          className="hidden aspect-[4/3] w-full rounded-2xl object-cover md:block"
          fetchPriority="high"
        />
      </section>

      {/* Trust */}
      <section className="border-y border-neutral-200 bg-white">
        <ul className="mx-auto grid max-w-6xl gap-8 px-6 py-10 md:grid-cols-3">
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
      <section className="mx-auto max-w-6xl px-6 py-16" aria-labelledby="popular-heading">
        <h2 id="popular-heading" className="text-2xl font-semibold tracking-tight text-ink">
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
      <section className="border-t border-neutral-200 bg-white" aria-labelledby="how-heading">
        <div className="mx-auto max-w-6xl px-6 py-16">
          <h2 id="how-heading" className="text-2xl font-semibold tracking-tight text-ink">
            How it works
          </h2>
          <ol className="mt-6 grid gap-8 md:grid-cols-3">
            {STEPS.map(([title, body], i) => (
              <li key={title}>
                <p className="text-sm font-semibold text-cobalt">Step {i + 1}</p>
                <p className="mt-1 text-base font-semibold text-ink">{title}</p>
                <p className="mt-1 text-sm text-neutral-600">{body}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      {/* Doer line */}
      <section className="mx-auto flex max-w-6xl flex-col items-start justify-between gap-3 px-6 py-12 sm:flex-row sm:items-center">
        <p className="text-base text-neutral-600">
          <span className="font-semibold text-ink">Want to earn on your schedule?</span> Pick up local jobs as a Doer.
        </p>
        <a
          href={doerAppUrl}
          className="rounded-xl border border-neutral-300 bg-white px-5 py-2.5 text-sm font-semibold text-ink transition-colors hover:border-neutral-400"
        >
          Become a Doer
        </a>
      </section>
    </div>
  );
}
