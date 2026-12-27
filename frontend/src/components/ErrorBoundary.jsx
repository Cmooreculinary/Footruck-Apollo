import { Component } from "react";
import { cardClass, primaryButton } from "@/components/PageShell";

// Shows a way out instead of a blank page when a screen fails, for example after an update replaced its files.
class ErrorBoundary extends Component {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <main className="flex min-h-screen items-center justify-center p-6 text-zinc-100">
        <div className={`${cardClass} max-w-md`} role="alert">
          <h1 className="font-heading text-2xl font-bold">This page stopped working</h1>
          <p className="my-3 text-zinc-300">Work you have already saved is safe. Reload the page to carry on.</p>
          <button type="button" className={primaryButton} onClick={() => window.location.reload()}>Reload</button>
        </div>
      </main>
    );
  }
}

export default ErrorBoundary;
