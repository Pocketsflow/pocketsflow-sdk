"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

export function RunButton() {
  const [said, setSaid] = useState<{ text: string; bad?: boolean }>();
  const [busy, setBusy] = useState(false);
  const router = useRouter();

  async function run() {
    setBusy(true);
    setSaid(undefined);
    const res = await fetch("/api/run", { method: "POST" }).catch(() => undefined);
    const body = (await res?.json().catch(() => undefined)) as { result?: string; error?: string } | undefined;
    setBusy(false);
    setSaid(res?.ok && body?.result ? { text: body.result } : { text: body?.error ?? "That didn't work. Try again.", bad: true });
    router.refresh(); // the numbers and the credits left
  }

  return (
    <div className="flex items-center gap-3">
      <p aria-live="polite" className={`text-sm ${said?.bad ? "text-bad" : "text-good"}`}>
        {said?.text}
      </p>
      <button type="button" onClick={run} disabled={busy} className="button">
        {busy ? "Running…" : "Run it"}
      </button>
    </div>
  );
}
