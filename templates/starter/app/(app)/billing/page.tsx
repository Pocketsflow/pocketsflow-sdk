import type { Metadata } from "next";
import { CopyKey } from "@/components/copy-key";
import { Pricing } from "@/components/pricing";
import { Stat, Stats } from "@/components/stats";
import { WaitForPayment } from "@/components/wait-for-payment";
import { billingFor } from "@/lib/billing";
import { catalog, type Every, findProduct, mode, money } from "@/lib/catalog";
import { offers, sellsCredits, sellsPlans } from "@/lib/offers";
import { requireUser } from "@/lib/session";

export const metadata: Metadata = { title: "Billing" };

const PROBLEMS: Record<string, string> = {
  setup: "This product isn't on sale yet.",
  checkout: "The checkout didn't open. Try again in a minute.",
};

const date = (value: string) => new Date(value).toLocaleDateString("en-US", { day: "numeric", month: "short", year: "numeric" });

const PER = { monthly: "a month", yearly: "a year" } as const;

const STATUS: Record<string, { text: string; tone: string }> = {
  trialing: { text: "Free trial", tone: "text-good" },
  past_due: { text: "Payment failed", tone: "text-bad" },
  unpaid: { text: "Payment failed", tone: "text-bad" },
  paused: { text: "Paused", tone: "text-warn" },
};

export default async function Billing({ searchParams }: PageProps<"/billing">) {
  const user = await requireUser("/billing");
  const { paid: just, problem } = await searchParams;
  const { subscription: active, stalled, subscriptions, purchases, credits, paid } = await billingFor(user.id);
  const subscription = active ?? stalled;

  // The buyer can be back here a second before the payment is.
  const bought = typeof just === "string" ? findProduct(just) : undefined;
  const recent = (createdAt: string) => Date.now() - new Date(createdAt).getTime() < 10 * 60_000;
  const arrived =
    !!bought && [...subscriptions, ...purchases].some((row) => row.product === bought.key && recent(row.createdAt));

  const plan = subscription && findProduct(subscription.product);
  const plans = subscription ? [] : catalog.products.filter((p) => p.type === "subscription");
  const extras = catalog.products.filter(
    (p) => p.type !== "subscription" && !(p.type === "one-time" && purchases.some((row) => row.product === p.key && !row.refunded)),
  );
  const keys = purchases.filter((p) => p.licenseKey && !p.refunded);
  const kept = purchases.filter((p) => !p.refunded && p.amount > 0);
  const card = kept.find((p) => p.card)?.card;
  const creditsBought = kept.reduce((sum, p) => sum + p.credits, 0);
  const spent = kept.filter((p) => p.currency === kept[0].currency).reduce((sum, p) => sum + p.amount, 0);
  const status = subscription?.cancelAtPeriodEnd
    ? { text: "Ends soon", tone: "text-warn" }
    : (STATUS[subscription?.status ?? ""] ?? { text: "Active", tone: "text-good" });

  let price: string | undefined;
  if (plan?.type === "subscription" && subscription) {
    const every = subscription.every as Every;
    const amount = plan.price[every];
    // Someone on an older offer pays its price, not today's.
    if (amount !== undefined && plan.ids[mode()][every] === subscription.offer) price = `${money(amount)} ${PER[every]}`;
    else price = `Paid ${every}`;
  }

  return (
    <>
      <div className="flex min-h-10 flex-wrap items-center justify-between gap-4">
        <h1 className="text-2xl font-semibold">Billing</h1>
        {subscription?.portalUrl && (
          <a href={subscription.portalUrl} className="button-quiet">
            Manage plan
          </a>
        )}
      </div>

      {typeof problem === "string" && PROBLEMS[problem] && (
        <p role="alert" className="mt-6 rounded-lg border px-4 py-3 text-sm text-bad">
          {PROBLEMS[problem]}
        </p>
      )}
      {bought &&
        (arrived ? (
          <p role="status" className="mt-6 rounded-lg border bg-panel px-4 py-3 text-sm">
            <span className="font-medium text-good">Thank you.</span> {bought.name} is ready.
          </p>
        ) : (
          <WaitForPayment name={bought.name} />
        ))}

      <div className="mt-6">
        <Stats>
          {(sellsPlans || !sellsCredits) && (
            <Stat
              name="Plan"
              value={plan?.name ?? (paid ? "Lifetime" : "Free")}
              badge={plan && <span className={`badge ${status.tone}`}>{status.text}</span>}
            >
              {status === STATUS.past_due || status === STATUS.unpaid ? "Update your card in Manage plan" : (price ?? (paid ? "Yours to keep" : "No plan yet"))}
            </Stat>
          )}
          {sellsCredits && (
            <Stat name="Credits left" value={credits.toLocaleString("en-US")}>
              {creditsBought ? (
                <span className="flex items-center gap-3">
                  <span aria-hidden className="h-1.5 grow overflow-hidden rounded-full bg-line">
                    <span className="block h-full rounded-full bg-brand" style={{ width: `${Math.min(100, (credits / creditsBought) * 100)}%` }} />
                  </span>
                  of {creditsBought.toLocaleString("en-US")}
                </span>
              ) : (
                "Buy a pack below"
              )}
            </Stat>
          )}
          <Stat name="Paid so far" value={money(spent / 100, kept[0]?.currency)}>
            {kept.length === 0 ? "No payments yet" : `${kept.length} payment${kept.length === 1 ? "" : "s"}${card ? `, ${card}` : ""}`}
          </Stat>
        </Stats>
      </div>

      {plans.length > 0 && (
        <section className="mt-10">
          <h2 className="mb-4 text-lg font-semibold">{subscriptions.length ? "Come back to a plan" : "Pick a plan"}</h2>
          <Pricing offers={offers(plans)} />
        </section>
      )}

      {extras.length > 0 && (
        <section className="mt-10">
          <h2 className="text-lg font-semibold">{sellsPlans ? "Add to your account" : "Buy"}</h2>
          <ul className="mt-4 divide-y rounded-xl border">
            {offers(extras).map((offer) => (
              <li key={offer.key} className="flex flex-wrap items-center justify-between gap-4 p-5">
                <div className="min-w-0">
                  <p className="font-medium">{offer.name}</p>
                  <p className="mt-0.5 text-sm text-quiet">{offer.description}</p>
                </div>
                <div className="flex items-center gap-5">
                  <span className="font-medium tabular-nums">{offer.prices.once?.amount}</span>
                  <a href={`/checkout/${offer.key}`} className="button h-9">
                    {offer.action}
                  </a>
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}

      {keys.length > 0 && (
        <section className="mt-10">
          <h2 className="text-lg font-semibold">License keys</h2>
          <ul className="mt-4 divide-y rounded-xl border">
            {keys.map((row) => (
              <li key={row.id} className="flex flex-wrap items-center justify-between gap-4 p-5">
                <div className="min-w-0">
                  <p className="font-medium">{findProduct(row.product)?.name ?? row.product}</p>
                  <p className="mt-1 font-mono text-sm break-all text-quiet select-all">{row.licenseKey}</p>
                </div>
                <CopyKey value={row.licenseKey ?? ""} />
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className="mt-10">
        <h2 className="text-lg font-semibold">Payments</h2>
        <div className="mt-4 overflow-x-auto rounded-xl border">
          {purchases.length > 0 ? (
            <table className="table">
              <thead>
                <tr>
                  <th>For</th>
                  <th>Date</th>
                  <th className="hidden sm:table-cell">Paid with</th>
                  <th className="hidden sm:table-cell">Status</th>
                  <th className="text-right">Amount</th>
                </tr>
              </thead>
              <tbody>
                {purchases.map((row) => (
                  <tr key={row.id}>
                    <td className="font-medium">{findProduct(row.product)?.name ?? row.product}</td>
                    <td className="whitespace-nowrap text-quiet">{date(row.createdAt)}</td>
                    <td className="hidden text-quiet sm:table-cell">{row.card ?? "Online payment"}</td>
                    <td className="hidden sm:table-cell">
                      <span className={`badge ${row.refunded ? "text-quiet" : "text-good"}`}>{row.refunded ? "Refunded" : "Paid"}</span>
                    </td>
                    <td className={`text-right font-medium tabular-nums ${row.refunded ? "text-quiet line-through" : ""}`}>{money(row.amount / 100, row.currency)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : (
            <p className="px-5 py-10 text-center text-sm text-quiet">
              {subscription?.status === "trialing" ? "Nothing to pay during your free trial." : "Your payments show up here."}
            </p>
          )}
        </div>
      </section>
    </>
  );
}
