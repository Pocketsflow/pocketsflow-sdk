"use client";

import { useState } from "react";
import type { Plan } from "@/lib/plans";

export function Actions({ plans }: { plans: Plan[] }) {
  const [message, setMessage] = useState("");

  async function subscribe(plan: string) {
    const res = await fetch("/api/subscribe", { method: "POST", body: JSON.stringify({ plan }) });
    const body = await res.json();
    if (body.url) window.location.href = body.url;
    else setMessage(body.error ?? "Could not open the checkout");
  }

  async function useFeature() {
    const res = await fetch("/api/pro-feature", { method: "POST" });
    const body = await res.json();
    setMessage(res.ok ? body.result : body.error);
  }

  return (
    <div style={{ display: "grid", gap: 12 }}>
      {plans.map((plan) => (
        <button key={plan.key} onClick={() => subscribe(plan.key)}>
          Go Pro {plan.frequency} (${plan.price.toFixed(2)}/{plan.frequency === "yearly" ? "year" : "month"})
        </button>
      ))}
      <button onClick={useFeature}>Use the Pro feature</button>
      {message && <p>{message}</p>}
    </div>
  );
}
