import { PROHIBITED_TASKS } from "@/lib/legal-content";

/** The prohibited-task list, collapsible, shown next to the post / accept checkbox. */
export function ProhibitedTasksList() {
  return (
    <details className="text-xs text-neutral-600">
      <summary className="cursor-pointer text-neutral-800 underline">See what isn&apos;t allowed on Done</summary>
      <ul className="mt-2 list-disc space-y-1 pl-5">
        {PROHIBITED_TASKS.map((item) => (
          <li key={item}>{item}</li>
        ))}
      </ul>
    </details>
  );
}
