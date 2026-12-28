import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { primaryButton, secondaryButton } from "@/components/PageShell";
import { apiClient } from "@/lib/api";
import { deviceStore } from "@/lib/deviceStore.mjs";
import { moveDeviceWork, moveWork, oneAtATime, planMove } from "@/lib/moveWork.mjs";
import { saveJson } from "@/lib/saveFile";

const finished = (result) => !result.failed.length && !result.waiting.length;

/**
 * Moves what is on this device into the account. Anything that needs no choice moves at once; the
 * rest is asked about, one choice per thing. onDone is called when the person can carry on.
 */
const MoveWork = ({ newAccount = false, onDone }) => {
  const [result, setResult] = useState(null);
  const [choices, setChoices] = useState({});
  const [busy, setBusy] = useState(true);

  const settle = useCallback((next) => {
    setResult(next);
    setBusy(false);
    if (finished(next)) {
      if (next.moved?.length) toast.success("Your work from this device is now in your account");
      onDone();
    }
  }, [onDone]);

  const run = useCallback(() => {
    setBusy(true);
    moveDeviceWork(apiClient, deviceStore, { newAccount }).then(settle).catch((error) => {
      setResult({ moved: [], waiting: [], failed: [{ label: "Your work on this device", reason: error.message }] });
      setBusy(false);
    });
  }, [newAccount, settle]);

  // Once, when the screen opens.
  useEffect(run, []); // eslint-disable-line react-hooks/exhaustive-deps

  const saveChoices = async () => {
    setBusy(true);
    try {
      settle(await oneAtATime(async () => (
        moveWork(apiClient, deviceStore, await planMove(apiClient, deviceStore.read()), { choices, newAccount })
      )));
    } catch (error) {
      setResult((now) => ({ ...now, failed: [{ label: "Your work on this device", reason: error.message }] }));
      setBusy(false);
    }
  };

  const keepCopy = () => {
    try {
      saveJson("foodtruck-apollo-copy.json", deviceStore.backup());
    } catch (error) {
      toast.error("Download failed", { description: error.message });
    }
  };

  if (!result) return <p role="status" className="text-zinc-300">Moving your work into your account…</p>;
  const { waiting, failed } = result;

  return (
    <div className="space-y-4" data-testid="move-work">
      {failed.length > 0 && (
        <div role="alert" className="rounded-xl border border-red-500/30 bg-red-500/10 p-4 text-sm text-red-200">
          <p className="font-semibold">Not everything moved. It is still on this device.</p>
          <ul className="mt-2 space-y-1">
            {failed.map((item) => <li key={item.label}>{item.label}: {item.reason}</li>)}
          </ul>
        </div>
      )}
      {waiting.length > 0 && (
        <>
          <div>
            <h2 className="font-heading text-2xl font-bold text-white">Which do you want to keep?</h2>
            <p className="mt-1 text-sm text-zinc-300">Your account already has these. The one you do not pick is thrown away.</p>
            <button type="button" className={`${secondaryButton} mt-2`} onClick={keepCopy} data-testid="move-copy-btn">Download a copy of this device first</button>
          </div>
          {waiting.map((item) => (
            <fieldset key={item.id} className="rounded-xl border border-white/15 p-3">
              <legend className="px-1 font-semibold text-white">{item.label}</legend>
              {[["device", "On this device", item.detail, item.when], ["account", "In your account", item.theirDetail, item.theirWhen]].map(([side, name, detail, when]) => (
                <label key={side} className="flex min-h-[44px] cursor-pointer items-center gap-3 py-1 text-sm text-zinc-200">
                  <input
                    type="radio" name={item.id} value={side} className="h-5 w-5 shrink-0 accent-[#EC5B13]"
                    checked={choices[item.id] === side}
                    onChange={() => setChoices((now) => ({ ...now, [item.id]: side }))}
                  />
                  <span className="min-w-0 break-words"><strong>{name}:</strong> {detail}{when}</span>
                </label>
              ))}
            </fieldset>
          ))}
        </>
      )}
      <div className="flex flex-wrap gap-3">
        {waiting.length > 0 ? (
          <button type="button" className={primaryButton} disabled={busy || waiting.some((item) => !choices[item.id])} onClick={saveChoices} data-testid="move-save-btn">
            {busy ? "Saving…" : "Keep these"}
          </button>
        ) : (
          <button type="button" className={primaryButton} disabled={busy} onClick={run}>{busy ? "Trying…" : "Try again"}</button>
        )}
        <button type="button" className={secondaryButton} disabled={busy} onClick={onDone} data-testid="move-later-btn">
          Do this later
        </button>
      </div>
      <p className="text-xs text-zinc-400">Anything left on this device can be moved from the Account screen.</p>
    </div>
  );
};

export default MoveWork;
