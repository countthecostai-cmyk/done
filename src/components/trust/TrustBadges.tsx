// Trust details shown wherever a Doer appears: star rating, Verified badge
// and the Done Guarantee. Shared so the customer pages (and later the phone
// app) all show trust the same way.
//
// Rules (schema comment on doer_profiles): never claim "verified" unless it
// actually is. Verified here means ID verified AND background check clear.

export type PublicDoer = {
  id: string;
  name: string;
  avatarUrl: string | null;
  ratingAvg: number | null;
  ratingCount: number;
  verified: boolean;
};

export function isVerifiedDoer(p: {
  identity_verified: boolean;
  background_check_status: string;
}) {
  return p.identity_verified && p.background_check_status === "clear";
}

export function RatingStars({
  avg,
  count,
  size = "sm",
}: {
  avg: number | null;
  count: number;
  size?: "sm" | "md";
}) {
  if (!avg || count === 0) {
    return <span className="text-xs font-medium text-neutral-500">New Doer</span>;
  }
  const rounded = Math.round(avg * 2) / 2;
  const star = size === "md" ? "h-4 w-4" : "h-3.5 w-3.5";
  return (
    <span className="inline-flex items-center gap-1" aria-label={`Rated ${avg.toFixed(1)} out of 5 from ${count} reviews`}>
      <span className="inline-flex" aria-hidden="true">
        {[1, 2, 3, 4, 5].map((i) => (
          <svg key={i} viewBox="0 0 20 20" className={star}>
            <defs>
              <linearGradient id={`half-${i}`}>
                <stop offset="50%" stopColor="#FFC53D" />
                <stop offset="50%" stopColor="#E5E5E5" />
              </linearGradient>
            </defs>
            <path
              d="M10 1.5l2.6 5.3 5.9.9-4.3 4.1 1 5.8L10 14.9l-5.2 2.7 1-5.8L1.5 7.7l5.9-.9z"
              fill={rounded >= i ? "#FFC53D" : rounded >= i - 0.5 ? `url(#half-${i})` : "#E5E5E5"}
            />
          </svg>
        ))}
      </span>
      <span className="text-xs font-semibold text-neutral-800">{avg.toFixed(1)}</span>
      <span className="text-xs text-neutral-500">({count})</span>
    </span>
  );
}

export function VerifiedBadge() {
  return (
    <span className="inline-flex items-center gap-1 rounded-full bg-cobalt-50 px-2 py-0.5 text-xs font-semibold text-cobalt-dark">
      <svg viewBox="0 0 20 20" className="h-3.5 w-3.5" aria-hidden="true">
        <path
          fill="currentColor"
          d="M10 1l2.2 1.6 2.7-.2.9 2.6 2.3 1.4-.8 2.6.8 2.6-2.3 1.4-.9 2.6-2.7-.2L10 19l-2.2-1.6-2.7.2-.9-2.6-2.3-1.4.8-2.6-.8-2.6 2.3-1.4.9-2.6 2.7.2z"
        />
        <path fill="#fff" d="M8.6 12.6L6.2 10.2l1.1-1.1 1.3 1.3 4-4 1.1 1.1z" />
      </svg>
      Verified
    </span>
  );
}

/** The Done Guarantee, stated as what the payment flow actually does. */
export function GuaranteeNote({ compact = false }: { compact?: boolean }) {
  return (
    <div className="flex items-start gap-2 text-xs text-neutral-600">
      <svg viewBox="0 0 20 20" className="mt-0.5 h-4 w-4 shrink-0 text-cobalt" aria-hidden="true">
        <path
          fill="currentColor"
          d="M10 1.5l7 2.6v5.1c0 4.3-2.9 7.9-7 9.3-4.1-1.4-7-5-7-9.3V4.1z"
        />
        <path fill="#fff" d="M8.7 12.4L6.3 10l1.1-1.1 1.3 1.3 3.9-3.9 1.1 1.1z" />
      </svg>
      <span>
        <span className="font-semibold text-neutral-900">Done Guarantee.</span>
        {compact ? " Your Doer is only paid once the job is done." : " You pay through Done, and your Doer is only paid once the job is marked done."}
      </span>
    </div>
  );
}

function initials(name: string) {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase())
    .join("");
}

export function DoerAvatar({ doer, size = 48 }: { doer: Pick<PublicDoer, "name" | "avatarUrl">; size?: number }) {
  const style = { width: size, height: size };
  if (doer.avatarUrl) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={doer.avatarUrl} alt="" style={style} className="rounded-full object-cover ring-2 ring-white" />;
  }
  return (
    <span
      style={style}
      className="inline-flex items-center justify-center rounded-full bg-ink text-sm font-bold text-white ring-2 ring-white"
      aria-hidden="true"
    >
      {initials(doer.name) || "D"}
    </span>
  );
}

/** The card a requester sees for the Doer on their task. */
export function DoerCard({ doer }: { doer: PublicDoer }) {
  return (
    <div className="flex items-center gap-3">
      <DoerAvatar doer={doer} />
      <div className="min-w-0">
        <div className="flex flex-wrap items-center gap-2">
          <p className="truncate font-semibold text-neutral-900">{doer.name}</p>
          {doer.verified && <VerifiedBadge />}
        </div>
        <RatingStars avg={doer.ratingAvg} count={doer.ratingCount} />
      </div>
    </div>
  );
}
