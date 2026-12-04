import { useState } from "react";
import { ApiError } from "../api/client";
import { useAuth } from "../auth/AuthContext";
import { Button } from "./ui";

/** Starts a temporary demo account (sample notes included). The page it sits on
 *  redirects logged-in demo users to the chat (see LandingPage / LoginPage). */
export function TryDemoButton({ className = "", label = "Try the demo" }: { className?: string; label?: string }) {
  const { startDemo } = useAuth();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const start = async () => {
    setBusy(true);
    setError(null);
    try {
      await startDemo();
    } catch (err) {
      setError(
        err instanceof ApiError && err.status === 404
          ? "The demo is not available right now. Please create a free account instead."
          : err instanceof ApiError ? err.message : "Could not start the demo. Please try again.",
      );
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className={className}>
      <Button variant="secondary" className="w-full" disabled={busy} onClick={() => void start()}>
        {busy ? "Preparing your demo…" : label}
      </Button>
      {error && <p className="mt-2 text-sm text-red-700" role="alert">{error}</p>}
    </div>
  );
}
