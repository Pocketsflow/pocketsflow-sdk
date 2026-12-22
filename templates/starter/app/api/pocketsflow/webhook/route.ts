import { constructWebhookEvent, type WebhookEventPayload } from "pocketsflow";
import { recordPurchase, refundPlanPayment, refundPurchase, saveSubscription } from "@/lib/billing";
import { productForId } from "@/lib/catalog";

type Event = WebhookEventPayload & {
  order?: { id: string };
  product?: { id: string };
  amount?: number;
  currency?: string;
  licenseKey?: { key: string };
  subscriptionCustomerId?: string | null;
  subscription?: { id: string; customerId?: string | null };
  subscriptionCustomer?: { status: string; active: boolean; cancelAtPeriodEnd: boolean };
  portalUrl?: string;
  paymentId?: string;
  paymentMethod?: { brand?: string | null; last4?: string | null } | null;
};

const cardOf = ({ paymentMethod: card }: Event) =>
  card?.last4 ? `${(card.brand ?? "card").replace(/^./, (first) => first.toUpperCase())} ${card.last4}` : undefined;

/**
 * Pocketsflow calls this when someone pays, renews, cancels or gets a refund.
 * On your computer `npm run dev` brings the events in. Once deployed:
 * npx pocketsflow webhook https://yourapp.com --live
 */
export async function POST(req: Request) {
  const raw = await req.text(); // the exact bytes, before any JSON parsing
  let event: Event;
  try {
    event = constructWebhookEvent<Event>(raw, req.headers, process.env.POCKETSFLOW_WEBHOOK_SECRET ?? "");
  } catch {
    return new Response("Bad signature", { status: 400 });
  }

  const userId = event.clientReferenceId ?? undefined;

  if (event.type === "order.completed" && event.order && userId) {
    const match = productForId(event.product?.id);
    if (match) {
      await recordPurchase({
        id: event.order.id,
        userId,
        product: match.product,
        amount: event.amount ?? 0,
        currency: event.currency ?? "usd",
        licenseKey: event.licenseKey?.key,
        card: cardOf(event),
      });
    }
  }

  // Every charge of a plan, for the list of payments. This amount is in whole units, not cents.
  if (event.type === "invoice.payment_succeeded" && event.paymentId && userId) {
    const match = productForId(event.subscription?.id);
    if (match) {
      await recordPurchase({
        id: event.paymentId,
        userId,
        product: match.product,
        amount: (event.amount ?? 0) * 100,
        currency: event.currency ?? "usd",
        card: cardOf(event),
      });
    }
  }

  if (event.type === "order.refunded" && !event.product?.id && userId) {
    await refundPlanPayment({ event: event.id, userId, amount: event.amount ?? 0 });
  } else if (event.type === "order.refunded" && event.order) {
    await refundPurchase({
      id: event.order.id,
      userId,
      product: productForId(event.product?.id)?.product,
      currency: event.currency ?? "usd",
    });
  }

  if (event.type.startsWith("customer.subscription.")) {
    const id = event.subscriptionCustomerId ?? event.subscription?.customerId;
    const match = productForId(event.subscription?.id);
    if (id && match?.every) {
      const ended = event.type === "customer.subscription.deleted";
      await saveSubscription({
        id,
        userId,
        product: match.product,
        every: match.every,
        offer: event.subscription!.id,
        status: ended ? "canceled" : (event.subscriptionCustomer?.status ?? "active"),
        active: !ended && (event.subscriptionCustomer?.active ?? true),
        cancelAtPeriodEnd: !ended && (event.subscriptionCustomer?.cancelAtPeriodEnd ?? false),
        portalUrl: event.portalUrl,
        eventAt: event.created,
      });
    }
  }

  return Response.json({ ok: true });
}
