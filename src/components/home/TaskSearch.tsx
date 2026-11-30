"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { SHOWCASE_TILES, matchTile } from "@/lib/showcase";

// The one thing the home page asks: "What do you need done?"
// Typing picks the closest task type and opens the booking form with it
// selected; anything we can't match opens the form so they can choose.
export function TaskSearch() {
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [pending, setPending] = useState(false);

  function go(slug: string | null) {
    setPending(true);
    router.push(slug ? `/request/new?type=${encodeURIComponent(slug)}` : "/request/new");
  }

  return (
    <div>
      <form
        role="search"
        onSubmit={(e) => {
          e.preventDefault();
          go(matchTile(query)?.taskTypeSlug ?? null);
        }}
        className="flex items-center gap-2 rounded-2xl border border-neutral-200 bg-white p-2 shadow-[0_1px_2px_rgba(0,0,0,0.04),0_8px_24px_rgba(14,17,22,0.06)] focus-within:border-neutral-300 focus-within:ring-4 focus-within:ring-cobalt/10"
      >
        <svg viewBox="0 0 20 20" className="ml-3 h-5 w-5 shrink-0 text-neutral-400" aria-hidden="true">
          <path
            fill="currentColor"
            d="M8.5 3a5.5 5.5 0 014.38 8.82l3.65 3.65-1.06 1.06-3.65-3.65A5.5 5.5 0 118.5 3zm0 1.5a4 4 0 100 8 4 4 0 000-8z"
          />
        </svg>
        <label htmlFor="task-search" className="sr-only">
          What do you need done?
        </label>
        <input
          id="task-search"
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="What do you need done?"
          autoComplete="off"
          enterKeyHint="search"
          className="min-w-0 flex-1 bg-transparent py-3 text-base text-ink placeholder:text-neutral-400 focus:outline-none"
        />
        <button
          type="submit"
          disabled={pending}
          className="shrink-0 rounded-xl bg-cobalt px-5 py-3 text-sm font-semibold text-white transition-colors hover:bg-cobalt-dark disabled:opacity-60"
        >
          {pending ? "Opening…" : "Find a Doer"}
        </button>
      </form>
      <ul className="mt-4 flex flex-wrap gap-2" aria-label="Popular tasks">
        {SHOWCASE_TILES.map((tile) => (
          <li key={tile.taskTypeSlug}>
            <button
              type="button"
              onClick={() => go(tile.taskTypeSlug)}
              className="rounded-full border border-neutral-200 bg-white px-3.5 py-1.5 text-sm text-neutral-700 transition-colors hover:border-neutral-300 hover:text-ink"
            >
              {tile.label}
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}
