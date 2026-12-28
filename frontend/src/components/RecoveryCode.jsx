import { Copy } from "lucide-react";
import { toast } from "sonner";
import { primaryButton, secondaryButton } from "@/components/PageShell";

// Shown until "I saved it". The server keeps only a scrambled copy, so nobody can look the code up later.
// replaced: what just happened, when this code takes the place of an older one.
const RecoveryCode = ({ code, onDone, replaced }) => {
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(code);
      toast.success("Code copied");
    } catch {
      toast.error("Copy did not work", { description: "Write the code down instead." });
    }
  };
  return (
    <div role="status" className="space-y-4 rounded-xl border border-[#EC5B13]/40 bg-[#EC5B13]/10 p-5" data-testid="recovery-code">
      <div>
        <p className="font-bold text-white">Save your {replaced ? "new " : ""}recovery code</p>
        {replaced && <p className="mt-1 text-sm text-zinc-300">{replaced} Your old recovery code no longer works.</p>}
        <p className="mt-1 text-sm text-zinc-300">
          Write it down or keep it with your passwords. It is the only way back in if you forget your password, and we cannot show it again.
        </p>
      </div>
      <p className="select-all break-words rounded-lg bg-black/40 px-2 py-3 text-center font-mono text-base text-white sm:text-lg">{code}</p>
      <div className="flex flex-wrap gap-3">
        <button type="button" className={secondaryButton} onClick={copy}><Copy className="h-4 w-4" /> Copy</button>
        <button type="button" className={primaryButton} onClick={onDone}>I saved it</button>
      </div>
    </div>
  );
};

export default RecoveryCode;
