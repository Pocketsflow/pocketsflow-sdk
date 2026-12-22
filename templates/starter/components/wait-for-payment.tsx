"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";

/** Checks every 2 seconds until the webhook has arrived, for up to a minute. */
export function WaitForPayment({ name }: { name: string }) {
  const router = useRouter();
  const [late, setLate] = useState(false);
  useEffect(() => {
    let checks = 0;
    const timer = setInterval(() => {
      router.refresh();
      if (++checks === 30) {
        clearInterval(timer);
        setLate(true);
      }
    }, 2000);
    return () => clearInterval(timer);
  }, [router]);
  return (
    <p role="status" className="mt-6 rounded-lg border px-4 py-3 text-sm text-quiet">
      {late ? `${name} is taking longer than usual. Reload this page in a few minutes.` : `Getting ${name} ready…`}
    </p>
  );
}
