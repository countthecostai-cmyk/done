import Link from "next/link";
import { getAvailableDoerCount } from "@/lib/doer-public";
import { HERO_PHOTO, SHOWCASE_TILES, unsplashUrl } from "@/lib/showcase";
import { GuaranteeNote, VerifiedBadge } from "@/components/trust/TrustBadges";

export const revalidate = 60; // the available-Doers count refreshes every minute

export default async function Home() {
  const available = await getAvailableDoerCount();
  const doerAppUrl = process.env.NEXT_PUBLIC_DOER_APP_URL ?? "#";

  return (
    <div>
      {/* Hero */}
      <section className="mx-auto grid max-w-6xl items-center gap-10 px-6 pb-12 pt-10 md:grid-cols-2 md:pt-16">
        <div className="animate-fade-up">
          {available !== null && available > 0 && (
            <p className="mb-4 inline-flex items-center gap-2 rounded-full bg-white px-3 py-1 text-xs font-semibold text-neutral-800 shadow-sm ring-1 ring-neutral-200">
              <span className="live-dot inline-block h-2 w-2 rounded-full bg-emerald-500 text-emerald-500" aria-hidden="true" />
              {available} {available === 1 ? "Doer" : "Doers"} available now
            </p>
          )}
          <h1 className="font-[family-name:var(--font-brand)] text-5xl font-extrabold leading-[1.05] tracking-tight text-ink md:text-6xl">
            Need something done<span className="text-cobalt">?</span>
          </h1>
          <p className="mt-4 max-w-xl text-lg text-neutral-600">
            There&apos;s a Doer for that. Book someone nearby for moving help,
            cleaning, yard work, errands, pet care and more. You only pay once the
            job is done.
          </p>
          <div className="mt-8 flex flex-wrap gap-3">
            <Link
              href="/request/new"
              className="rounded-xl bg-cobalt px-6 py-3.5 text-sm font-semibold text-white shadow-lg shadow-cobalt/25 transition hover:-translate-y-0.5 hover:bg-cobalt-dark"
            >
              Book a Doer
            </Link>
            <a
              href={doerAppUrl}
              className="rounded-xl border border-neutral-300 bg-white px-6 py-3.5 text-sm font-semibold text-neutral-900 transition hover:-translate-y-0.5 hover:border-neutral-400"
            >
              Become a Doer
            </a>
          </div>
        </div>
        <div className="relative animate-fade-up [animation-delay:120ms]">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={unsplashUrl(HERO_PHOTO.photo, 1200)}
            alt={HERO_PHOTO.alt}
            className="aspect-[4/3] w-full rounded-3xl object-cover shadow-xl"
            fetchPriority="high"
          />
          <div className="absolute -bottom-5 left-5 right-5 rounded-2xl bg-white/95 p-4 shadow-lg ring-1 ring-neutral-200 backdrop-blur sm:right-auto sm:max-w-xs">
            <GuaranteeNote compact />
          </div>
        </div>
      </section>

      {/* Category tiles */}
      <section className="mx-auto max-w-6xl px-6 pb-14 pt-8" aria-labelledby="categories-heading">
        <h2 id="categories-heading" className="mb-5 text-2xl font-bold tracking-tight text-ink">
          What do you need done?
        </h2>
        <ul className="grid grid-cols-2 gap-3 sm:gap-4 md:grid-cols-3">
          {SHOWCASE_TILES.map((tile, i) => (
            <li key={tile.taskTypeSlug} className="animate-fade-up" style={{ animationDelay: `${i * 60}ms` }}>
              <Link
                href={`/request/new?type=${tile.taskTypeSlug}`}
                className="group relative block aspect-[4/3] overflow-hidden rounded-2xl bg-neutral-200 shadow-sm ring-1 ring-black/5 transition hover:-translate-y-1 hover:shadow-lg focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-cobalt/50"
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={unsplashUrl(tile.photo, 640)}
                  alt={tile.alt}
                  loading="lazy"
                  className="absolute inset-0 h-full w-full object-cover transition duration-500 group-hover:scale-105"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/20 to-transparent" />
                <div className="absolute inset-x-0 bottom-0 p-3 sm:p-4">
                  <p className="text-base font-bold text-white sm:text-lg">{tile.label}</p>
                  <p className="hidden text-xs text-white/85 sm:block">{tile.blurb}</p>
                </div>
              </Link>
            </li>
          ))}
        </ul>
        <p className="mt-4 text-sm text-neutral-600">
          Something else?{" "}
          <Link href="/request/new" className="font-semibold text-cobalt underline-offset-4 hover:underline">
            See every task
          </Link>
        </p>
      </section>

      {/* Trust */}
      <section className="border-y border-neutral-200 bg-white">
        <div className="mx-auto grid max-w-6xl gap-6 px-6 py-10 md:grid-cols-3">
          <div>
            <VerifiedBadge />
            <p className="mt-2 text-sm text-neutral-600">
              Look for the Verified badge: that Doer&apos;s ID is checked and their background check is clear.
            </p>
          </div>
          <div>
            <p className="text-sm font-semibold text-neutral-900">
              <span className="text-brand-amber" aria-hidden="true">★★★★★</span> Real ratings
            </p>
            <p className="mt-2 text-sm text-neutral-600">
              Ratings only come from people who booked and finished a job.
            </p>
          </div>
          <div>
            <GuaranteeNote />
          </div>
        </div>
      </section>

      {/* How it works */}
      <section className="mx-auto max-w-6xl px-6 py-14" aria-labelledby="how-heading">
        <h2 id="how-heading" className="mb-6 text-2xl font-bold tracking-tight text-ink">
          How it works
        </h2>
        <ol className="grid gap-4 md:grid-cols-3">
          {[
            ["Pick what you need", "Choose a task and see the price before you book."],
            ["A local Doer takes it", "Follow along live, from on the way to done."],
            ["Pay when it's done", "Rate your Doer and tip if you like."],
          ].map(([title, body], i) => (
            <li key={title} className="rounded-2xl bg-white p-5 shadow-sm ring-1 ring-neutral-200">
              <span className="mb-3 inline-flex h-8 w-8 items-center justify-center rounded-full bg-ink text-sm font-bold text-white">
                {i + 1}
              </span>
              <p className="font-semibold text-neutral-900">{title}</p>
              <p className="mt-1 text-sm text-neutral-600">{body}</p>
            </li>
          ))}
        </ol>
      </section>

      {/* Doer CTA */}
      <section className="px-6 pb-16">
        <div className="mx-auto flex max-w-6xl flex-col items-start justify-between gap-4 rounded-3xl bg-ink px-8 py-10 text-white md:flex-row md:items-center">
          <div>
            <p className="font-[family-name:var(--font-brand)] text-3xl font-extrabold">
              Earn on your schedule<span className="text-brand-amber">.</span>
            </p>
            <p className="mt-1 text-sm text-white/75">Pick up local jobs near you and get paid when they&apos;re done.</p>
          </div>
          <a
            href={doerAppUrl}
            className="rounded-xl bg-brand-amber px-6 py-3 text-sm font-semibold text-ink transition hover:-translate-y-0.5"
          >
            Become a Doer
          </a>
        </div>
      </section>
    </div>
  );
}
