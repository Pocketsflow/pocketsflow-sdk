import type { Metadata } from "next";
import Link from "next/link";
import { RunButton } from "@/components/run-button";
import { Stat, Stats } from "@/components/stats";
import { UsageChart } from "@/components/usage-chart";
import { billingFor } from "@/lib/billing";
import { findProduct } from "@/lib/catalog";
import { sellsCredits } from "@/lib/offers";
import { requireUser } from "@/lib/session";
import { usageFor } from "@/lib/usage";

export const metadata: Metadata = { title: "Home" };

const time = (value: string) =>
  new Date(value).toLocaleString("en-US", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });

/** Your app goes here. This page shows one paid feature: the button, what it did and what it cost. */
export default async function Dashboard() {
  const user = await requireUser("/dashboard");
  const [billing, usage] = await Promise.all([billingFor(user.id), usageFor(user.id)]);
  const plan = billing.subscription && findProduct(billing.subscription.product);
  const allowed = billing.paid || billing.credits > 0;
  const first = user.name.split(" ")[0];

  return (
    <>
      <div className="flex min-h-10 flex-wrap items-center justify-between gap-4">
        <h1 className="text-2xl font-semibold">{first ? `Hi ${first}` : "Hi"}</h1>
        {allowed ? (
          <RunButton />
        ) : (
          <Link href="/billing" className="button">
            {sellsCredits ? "Buy credits" : "Upgrade to run it"}
          </Link>
        )}
      </div>

      <div className="mt-6">
        <Stats>
          <Stat name="Today" value={usage.today.toLocaleString("en-US")}>
            {usage.today === 1 ? "run" : "runs"}
          </Stat>
          <Stat name="Last 7 days" value={usage.week.toLocaleString("en-US")}>
            {usage.week === 1 ? "run" : "runs"}
          </Stat>
          {sellsCredits && !billing.paid ? (
            <Stat name="Credits left" value={billing.credits.toLocaleString("en-US")}>
              1 for each run
            </Stat>
          ) : (
            <Stat name="Plan" value={plan?.name ?? (billing.paid ? "Lifetime" : "Free")}>
              {billing.paid ? "Runs included" : "No runs yet"}
            </Stat>
          )}
        </Stats>
      </div>

      <section className="card mt-4">
        <h2 className="mb-6 text-sm font-medium">Runs in the last 14 days</h2>
        <UsageChart days={usage.days} />
      </section>

      <section className="mt-4 overflow-hidden rounded-xl border">
        <h2 className="px-5 py-4 text-sm font-medium">Latest runs</h2>
        {usage.recent.length > 0 ? (
          <table className="table">
            <thead>
              <tr>
                <th>Name</th>
                <th>When</th>
                <th className="text-right">Cost</th>
              </tr>
            </thead>
            <tbody>
              {usage.recent.map((use) => (
                <tr key={use.id}>
                  <td className="font-medium">{use.name}</td>
                  <td className="text-quiet">{time(use.createdAt)}</td>
                  <td className="text-right">{use.credits ? `${use.credits} credit${use.credits === 1 ? "" : "s"}` : "Included"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : (
          <p className="border-t px-5 py-10 text-center text-sm text-quiet">
            {allowed ? "Nothing yet. Press Run it and it shows up here." : "Your runs show up here."}
          </p>
        )}
      </section>

      {process.env.NODE_ENV === "development" && (
        <p className="mt-6 text-xs leading-relaxed text-quiet">
          Only you see this: the page is <code className="text-text">app/(app)/dashboard/page.tsx</code>, the work behind the button is{" "}
          <code className="text-text">app/api/run/route.ts</code>.
        </p>
      )}
    </>
  );
}
