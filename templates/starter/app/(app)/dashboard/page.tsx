import type { Metadata } from "next";
import Link from "next/link";
import { RunButton } from "@/components/run-button";
import { billingFor } from "@/lib/billing";
import { findProduct } from "@/lib/catalog";
import { sellsCredits } from "@/lib/offers";
import { requireUser } from "@/lib/session";

export const metadata: Metadata = { title: "Home" };

export default async function Dashboard() {
  const user = await requireUser("/dashboard");
  const billing = await billingFor(user.id);
  const plan = billing.subscription && findProduct(billing.subscription.product);
  const allowed = billing.paid || billing.credits > 0;
  const first = user.name.split(" ")[0];

  return (
    <>
      <h1 className="text-3xl font-semibold">{first ? `Hi ${first}` : "Hi"}</h1>
      <div className="mt-8 grid gap-4 sm:grid-cols-3">
        {/* Your app goes here. This card shows one feature people pay for. */}
        <section className="card sm:col-span-2">
          <h2 className="font-medium tracking-tight">Your first paid feature</h2>
          <p className="mt-2 max-w-md text-sm leading-relaxed text-quiet">
            {allowed
              ? "You have access, so this button works. Build your product here."
              : `This button only works for people who paid. ${sellsCredits ? "Buy credits" : "Upgrade"} to try it.`}
          </p>
          <RunButton allowed={allowed} />
          <p className="mt-8 border-t pt-4 font-mono text-xs leading-relaxed text-quiet">
            app/(app)/dashboard/page.tsx
            <br />
            app/api/run/route.ts
          </p>
        </section>

        <section className="card flex flex-col justify-between gap-8">
          <div>
            <h2 className="text-sm text-quiet">{sellsCredits && !plan ? "Credits left" : "Your plan"}</h2>
            <p className="mt-1 text-2xl font-medium tracking-tight">
              {sellsCredits && !plan ? (
                <span className="font-mono">{billing.credits.toLocaleString("en-US")}</span>
              ) : (
                (plan?.name ?? (billing.paid ? "Lifetime" : "Free"))
              )}
            </p>
            {sellsCredits && plan && <p className="mt-2 text-sm text-quiet">{billing.credits.toLocaleString("en-US")} credits left</p>}
          </div>
          <Link href="/billing" className={billing.paid ? "button-quiet" : "button"}>
            {billing.paid ? "Billing" : sellsCredits ? "Buy credits" : "Upgrade"}
          </Link>
        </section>
      </div>
    </>
  );
}
