import { useEffect, useState } from "react";
import Dialog from "@/components/Dialog";
import { primaryButton, secondaryButton } from "@/components/PageShell";

let show = null;

/** Asks a yes-or-no question in the app's own box: ask({ title, text, yes, no }) resolves to true or false. */
export const ask = (question) => new Promise((resolve) => {
  if (show) show({ ...question, resolve });
  else resolve(false);
});

/** Where those questions appear. Once, around the whole app. */
export const AskHost = () => {
  const [question, setQuestion] = useState(null);
  useEffect(() => {
    show = setQuestion;
    return () => { show = null; };
  }, []);
  const answer = (value) => {
    question.resolve(value);
    setQuestion(null);
  };
  return (
    <Dialog
      open={Boolean(question)} onClose={() => answer(false)} title={question?.title}
      actions={(
        <>
          <button type="button" className={secondaryButton} onClick={() => answer(false)} data-autofocus data-testid="ask-no">{question?.no || "Cancel"}</button>
          <button type="button" className={primaryButton} onClick={() => answer(true)} data-testid="ask-yes">{question?.yes}</button>
        </>
      )}
    >
      <p>{question?.text}</p>
    </Dialog>
  );
};
