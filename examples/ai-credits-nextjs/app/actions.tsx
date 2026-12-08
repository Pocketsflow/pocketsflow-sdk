"use client";

import { useState } from "react";
import type { Pack } from "@/lib/packs";

export function Actions({ packs }: { packs: Pack[] }) {
  const [message, setMessage] = useState("");

  async function buy(productId: string) {
    const res = await fetch("/api/buy", { method: "POST", body: JSON.stringify({ productId }) });
    const body = await res.json();
    if (body.url) window.location.href = body.url;
    else setMessage(body.error ?? "Could not open the checkout");
  }

  async function generate() {
    const res = await fetch("/api/generate", { method: "POST" });
    const body = await res.json();
    setMessage(res.ok ? `${body.result} (${body.balance} left)` : `${body.error} (${body.balance} left)`);
    if (res.ok) window.location.reload();
  }

  return (
    <div style={{ display: "grid", gap: 12 }}>
      {packs.map((pack) => (
        <button key={pack.productId} onClick={() => buy(pack.productId)}>
          Buy {pack.name} (${pack.price.toFixed(2)})
        </button>
      ))}
      <button onClick={generate}>Generate (10 credits)</button>
      {message && <p>{message}</p>}
    </div>
  );
}
