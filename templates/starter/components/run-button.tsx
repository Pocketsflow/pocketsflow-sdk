"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

export function RunButton({ allowed }: { allowed: boolean }) {
  const [result, setResult] = useState("");
  const [problem, setProblem] = useState("");
  const [busy, setBusy] = useState(false);
  const router = useRouter();

  async function run() {
    setBusy(true);
    setProblem("");
    const res = await fetch("/api/run", { method: "POST" }).catch(() => undefined);
    const body = (await res?.json().catch(() => undefined)) as { result?: string; error?: string } | undefined;
    setBusy(false);
    if (res?.ok && body?.result) setResult(body.result);
    else setProblem(body?.error ?? "That didn't work. Try again.");
    router.refresh(); // the credits left
  }

  return (
    <div className="mt-6">
      <button type="button" onClick={run} disabled={busy || !allowed} className="button">
        {busy ? "Running…" : "Run it"}
      </button>
      <p aria-live="polite" className={`mt-3 min-h-5 text-sm ${problem ? "text-bad" : "text-good"}`}>
        {problem || result}
      </p>
    </div>
  );
}
