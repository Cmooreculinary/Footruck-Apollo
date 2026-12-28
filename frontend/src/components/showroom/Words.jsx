// Trade words from store listings, explained on tap.
import { GLOSSARY } from "@/config/equipment";
import { termsFor } from "./terms.mjs";

export const WordChips = ({ terms }) => (terms.length ? (
  <div className="flex flex-wrap items-start gap-2">
    {terms.map((term) => (
      <details key={term} className="max-w-full rounded-lg border border-white/15 open:w-full open:bg-black/30">
        <summary className="cursor-pointer list-none px-3 text-sm text-zinc-200 underline decoration-dotted underline-offset-4">What is {term}?</summary>
        <p className="px-3 pb-3 text-sm text-zinc-300">{GLOSSARY[term]}</p>
      </details>
    ))}
  </div>
) : null);

export const ItemWords = ({ item, all = false }) => <WordChips terms={termsFor(item, all)} />;
