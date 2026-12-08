import { PLANS } from "@/lib/plans";
import { activeSubscriptionOf } from "@/lib/subscriptions";
import { peekUserId } from "@/lib/session";
import { Actions } from "./actions";

export const dynamic = "force-dynamic";

export default async function Home({ searchParams }: { searchParams: Promise<{ subscribed?: string }> }) {
  const userId = await peekUserId();
  const sub = userId ? activeSubscriptionOf(userId) : undefined;
  const { subscribed } = await searchParams;

  return (
    <main>
      <h1>SaaS subscription example</h1>
      {subscribed && <p>Payment received. Pro unlocks as soon as the webhook arrives.</p>}
      <p>
        Plan: <strong data-testid="plan">{sub?.active ? "Pro" : "Free"}</strong>
        {sub && ` (${sub.status}${sub.cancelAtPeriodEnd ? ", ends at period end" : ""})`}
      </p>
      {sub?.portalUrl && (
        <p>
          <a href={sub.portalUrl}>Manage billing</a> (change card, cancel, invoices)
        </p>
      )}
      {PLANS.length === 0 ? (
        <p>No plans yet. Run <code>npm run setup</code> to create them.</p>
      ) : (
        <Actions plans={sub?.active ? [] : PLANS} />
      )}
    </main>
  );
}
