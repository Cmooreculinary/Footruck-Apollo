import SupportLink from "@/components/SupportLink";
import { LEGAL, LEGAL_DRAFT } from "@/config/legal";

/** The privacy policy or the terms. `heading` is the level that fits where it is shown. */
const LegalText = ({ document, heading: Heading = "h2" }) => (
  <div className="space-y-6">
    {LEGAL_DRAFT && (
      <p role="note" className="rounded-xl border border-amber-500/40 bg-amber-500/5 p-4 text-sm text-amber-200" data-testid="legal-draft">
        Draft. A lawyer has not reviewed this yet, and it is not in force.
      </p>
    )}
    {LEGAL[document].sections.map(([title, paragraphs]) => (
      <section key={title}>
        <Heading className="font-heading text-xl font-bold">{title}</Heading>
        {paragraphs.map((paragraph) => <p key={paragraph} className="mt-2 text-zinc-300">{paragraph}</p>)}
      </section>
    ))}
    <section>
      <Heading className="font-heading text-xl font-bold">Contact</Heading>
      <SupportLink className="!px-0 underline" />
    </section>
  </div>
);

export default LegalText;
