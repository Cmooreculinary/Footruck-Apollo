import { Component } from "react";
import { cardClass, primaryButton, secondaryButton } from "@/components/PageShell";
import { isMissingFile, isReachable } from "@/lib/loadProblem";

const RELOADED = "apollo.reloaded";
const ONE_MINUTE = 60_000;

/** Reloads to pick up a newly published version. Never twice in a minute, so it cannot loop. */
const loadNewVersion = () => {
  try {
    if (Date.now() - Number(sessionStorage.getItem(RELOADED) || 0) < ONE_MINUTE) return false;
    sessionStorage.setItem(RELOADED, String(Date.now()));
  } catch {
    return false; // Without storage there is no way to stop a loop.
  }
  window.location.reload();
  return true;
};

// Shows a way out instead of a blank page when a screen fails. Two causes are not faults:
// no connection, and an update that replaced the files of a page left open.
class ErrorBoundary extends Component {
  state = { problem: "", trying: false, still: false };

  static getDerivedStateFromError(error) {
    if (!isMissingFile(error)) return { problem: "crash" };
    return { problem: navigator.onLine === false ? "offline" : "update" };
  }

  componentDidCatch() {
    if (this.state.problem === "update" && !loadNewVersion()) this.setState({ problem: "offline" });
  }

  // Reloading without a connection would end on the browser's own error page, so look first.
  retry = async () => {
    this.setState({ trying: true });
    if (this.state.problem !== "offline" || await isReachable()) window.location.reload();
    else this.setState({ trying: false, still: true });
  };

  render() {
    const { problem, trying, still } = this.state;
    if (!problem) return this.props.children;
    if (problem === "update") {
      return <main className="flex min-h-screen items-center justify-center p-6 text-zinc-300"><p role="status">Getting the newest version…</p></main>;
    }
    const offline = problem === "offline";
    return (
      <main className="flex min-h-screen items-center justify-center p-6 text-zinc-100">
        <div className={`${cardClass} max-w-md`} role="alert">
          <h1 className="font-heading text-2xl font-bold">{offline ? "This screen could not load" : "This page stopped working"}</h1>
          <p className="my-3 text-zinc-300">{offline ? (still ? "There is still no connection. " : "Your connection may be weak or gone. ") : ""}Your saved work is safe.</p>
          <div className="flex flex-wrap gap-3">
            <button type="button" className={primaryButton} onClick={this.retry} disabled={trying}>{trying ? "Trying…" : offline ? "Try again" : "Reload"}</button>
            <a href="/dashboard" className={secondaryButton}>Go to my plan</a>
          </div>
        </div>
      </main>
    );
  }
}

export default ErrorBoundary;
