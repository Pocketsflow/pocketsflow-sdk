import type { Metadata } from "next";
import { Pricing } from "@/components/pricing";
import { WaitForPayment } from "@/components/wait-for-payment";
import { billingFor } from "@/lib/billing";
import { catalog, findProduct, money } from "@/lib/catalog";
import { offers } from "@/lib/offers";
import { requireUser } from "@/lib/session";

export const metadata: Metadata = { title: "Billing" };

const PROBLEMS: Record<string, string> = {
  setup: "This product isn't on sale yet.",
  checkout: "The checkout didn't open. Try again in a minute.",
};

const date = (value: string) => new Date(value).toLocaleDateString("en-US", { day: "numeric", month: "short", year: "numeric" });

export default async function Billing({ searchParams }: PageProps<"/billing">) {
  const user = await requireUser("/billing");
  const { paid, problem } = await searchParams;
  const { subscription, subscriptions, purchases, credits } = await billingFor(user.id);

  // The buyer can be back here a second before the payment is.
  const bought = typeof paid === "string" ? findProduct(paid) : undefined;
  const recent = (createdAt: string) => Date.now() - new Date(createdAt).getTime() < 10 * 60_000;
  const arrived =
    !!bought && [...subscriptions, ...purchases].some((row) => row.product === bought.key && recent(row.createdAt));

  const plan = subscription && findProduct(subscription.product);
  const forSale = catalog.products.filter((p) => {
    if (p.type === "subscription") return !subscription;
    if (p.type === "one-time") return !purchases.some((row) => row.product === p.key && !row.refunded);
    return true;
  });
  const keys = purchases.filter((p) => p.licenseKey && !p.refunded);

  return (
    <>
      <h1 className="text-3xl font-semibold">Billing</h1>

      {typeof problem === "string" && PROBLEMS[problem] && (
        <p role="alert" className="mt-6 rounded-lg border px-4 py-3 text-sm text-bad">
          {PROBLEMS[problem]}
        </p>
      )}
      {bought && (arrived ? (
        <p role="status" className="mt-6 rounded-lg border px-4 py-3 text-sm">
          <span className="font-medium text-good">Thank you.</span> {bought.name} is ready.
        </p>
      ) : (
        <WaitForPayment name={bought.name} />
      ))}

      {(plan || credits > 0 || keys.length > 0) && (
        <div className="mt-8 grid gap-4 sm:grid-cols-2">
          {plan && subscription && (
            <section className="card flex flex-col justify-between gap-8">
              <div>
                <h2 className="text-sm text-quiet">Your plan</h2>
                <p className="mt-1 text-2xl font-medium tracking-tight">{plan.name}</p>
                <p className="mt-1 text-sm text-quiet">
                  {subscription.cancelAtPeriodEnd
                    ? "Ends at the end of the period you paid for."
                    : subscription.status === "past_due"
                      ? "Your last payment failed. Update your card to keep it."
                      : `Paid ${subscription.every}`}
                </p>
              </div>
              {subscription.portalUrl && (
                <a href={subscription.portalUrl} className="button-quiet">
                  Change, update card or cancel
                </a>
              )}
            </section>
          )}
          {credits > 0 && (
            <section className="card">
              <h2 className="text-sm text-quiet">Credits left</h2>
              <p className="mt-1 font-mono text-2xl font-medium">{credits.toLocaleString("en-US")}</p>
            </section>
          )}
          {keys.map((row) => (
            <section key={row.id} className="card">
              <h2 className="text-sm text-quiet">{findProduct(row.product)?.name ?? "License key"}</h2>
              <p className="mt-2 font-mono text-sm break-all select-all">{row.licenseKey}</p>
            </section>
          ))}
        </div>
      )}

      {forSale.length > 0 && (
        <section className="mt-12">
          <h2 className="mb-6 text-xl font-semibold">{plan || purchases.length ? "Get more" : "Pick what fits"}</h2>
          <Pricing offers={offers(forSale)} />
        </section>
      )}

      {purchases.length > 0 && (
        <section className="mt-12">
          <h2 className="text-xl font-semibold">Payments</h2>
          <div className="mt-4 overflow-x-auto rounded-xl border">
            <table className="w-full text-left text-sm">
              <tbody>
                {purchases.map((row) => (
                  <tr key={row.id} className="border-b last:border-0">
                    <td className="px-5 py-3.5 font-medium">{findProduct(row.product)?.name ?? row.product}</td>
                    <td className="px-5 py-3.5 text-quiet">{date(row.createdAt)}</td>
                    <td className="px-5 py-3.5 text-right font-mono">
                      {row.refunded ? <span className="text-quiet">Refunded</span> : money(row.amount / 100, row.currency)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </>
  );
}
