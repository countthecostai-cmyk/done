import type { LegalSection } from "@/lib/legal-content";

/** Renders the Terms / Doer Agreement text from lib/legal-content.ts. */
export function LegalDocument({
  title,
  version,
  intro,
  sections,
}: {
  title: string;
  version: string;
  intro?: React.ReactNode;
  sections: LegalSection[];
}) {
  return (
    <article className="mx-auto max-w-2xl px-6 py-10 text-sm leading-6 text-neutral-800">
      <h1 className="text-2xl font-semibold text-neutral-900">{title}</h1>
      <p className="mt-1 text-xs text-neutral-500">Version {version}</p>
      {intro && <div className="mt-4">{intro}</div>}
      {sections.map((section) => (
        <section key={section.heading} className="mt-8">
          <h2 className="text-base font-semibold text-neutral-900">{section.heading}</h2>
          {section.body.map((block, i) =>
            Array.isArray(block) ? (
              <ul key={i} className="mt-3 list-disc space-y-1.5 pl-5">
                {block.map((item) => (
                  <li key={item}>{item}</li>
                ))}
              </ul>
            ) : (
              <p key={i} className="mt-3">
                {block}
              </p>
            )
          )}
        </section>
      ))}
    </article>
  );
}
