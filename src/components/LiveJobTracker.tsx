import type { TaskStatus } from "@/lib/task-state-machine";

// DoorDash-style progress bar for one task. Pure display: the page already
// refreshes on every status change (TaskDetailRealtime), so this re-renders
// live without its own subscription.

const STEPS = [
  { key: "requested", label: "Requested" },
  { key: "matched", label: "Matched" },
  { key: "en_route", label: "On the way" },
  { key: "arrived", label: "Arrived" },
  { key: "in_progress", label: "Working" },
  { key: "done", label: "Done" },
] as const;

const STEP_FOR_STATUS: Partial<Record<TaskStatus, number>> = {
  requested: 0,
  matching: 0,
  quoted: 0,
  accepted: 1,
  scheduled: 1,
  en_route: 2,
  arrived: 3,
  in_progress: 4,
  completed: 5,
  payout_pending: 5,
  payout_completed: 5,
};

const HEADLINE: Partial<Record<TaskStatus, string>> = {
  requested: "Request sent",
  matching: "Finding your Doer",
  quoted: "Your Doer sent a quote",
  accepted: "Your Doer is booked",
  scheduled: "Your Doer is booked",
  en_route: "Your Doer is on the way",
  arrived: "Your Doer has arrived",
  in_progress: "Your job is underway",
  completed: "Job done",
  payout_pending: "Job done",
  payout_completed: "Job done",
};

const DOER_HEADLINE: Partial<Record<TaskStatus, string>> = {
  requested: "Open job",
  matching: "Open job",
  quoted: "Quote sent",
  accepted: "You're booked",
  scheduled: "You're booked",
  en_route: "You're on the way",
  arrived: "You've arrived",
  in_progress: "Job underway",
  completed: "Job done",
  payout_pending: "Job done, payout on its way",
  payout_completed: "Job done and paid",
};

/** Shared by the Done (requester) and Doer apps; `viewer` picks the wording. */
export function LiveJobTracker({
  status,
  viewer = "requester",
}: {
  status: TaskStatus;
  viewer?: "requester" | "doer";
}) {
  const current = STEP_FOR_STATUS[status];
  if (current === undefined) return null; // cancelled, expired, disputed…: no tracker

  const finished = current === STEPS.length - 1;
  const pct = (current / (STEPS.length - 1)) * 100;

  return (
    <section
      aria-label="Job progress"
      className="mb-6 overflow-hidden rounded-2xl border border-neutral-200 bg-white p-5 shadow-sm animate-fade-up"
    >
      <div className="mb-4 flex items-center gap-2">
        {!finished && (
          <span className="live-dot inline-block h-2.5 w-2.5 rounded-full bg-cobalt text-cobalt" aria-hidden="true" />
        )}
        <p className="text-lg font-bold text-neutral-900" aria-live="polite">
          {(viewer === "doer" ? DOER_HEADLINE : HEADLINE)[status]}
        </p>
      </div>

      <div className="relative mb-3 h-1.5 rounded-full bg-neutral-100">
        <div
          className="absolute inset-y-0 left-0 rounded-full bg-cobalt transition-[width] duration-700 ease-out"
          style={{ width: `${pct}%` }}
        />
      </div>

      <ol className="grid grid-cols-6 gap-1">
        {STEPS.map((step, i) => {
          const done = i < current || (finished && i === current);
          const active = i === current && !finished;
          return (
            <li key={step.key} className="flex flex-col items-center text-center">
              <span
                className={`mb-1 flex h-5 w-5 items-center justify-center rounded-full text-[10px] font-bold ${
                  done
                    ? "bg-cobalt text-white"
                    : active
                      ? "border-2 border-cobalt bg-white text-cobalt"
                      : "border border-neutral-300 bg-white text-neutral-400"
                }`}
                aria-hidden="true"
              >
                {done ? "✓" : i + 1}
              </span>
              <span
                className={`text-[11px] leading-tight ${
                  active ? "font-semibold text-neutral-900" : done ? "text-neutral-700" : "text-neutral-500"
                }`}
              >
                {step.label}
                {active && <span className="sr-only"> (current step)</span>}
              </span>
            </li>
          );
        })}
      </ol>
    </section>
  );
}
