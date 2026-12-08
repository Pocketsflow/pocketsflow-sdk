import { constructWebhookEvent, type WebhookEventPayload } from "pocketsflow";
import { applyOnce } from "@/lib/subscriptions";

type SubscriptionEvent = WebhookEventPayload & {
  subscriptionCustomerId?: string | null;
  subscription?: { id: string; customerId?: string | null };
  subscriptionCustomer?: { status: string; active: boolean; cancelAtPeriodEnd: boolean; paused: boolean };
  status?: string;
  portalUrl?: string;
};

/**
 * Developers -> Webhooks: point an endpoint at /api/pocketsflow/webhook with
 * customer.subscription.created, .updated, .deleted, .pause and .resumed.
 */
export async function POST(req: Request) {
  const raw = await req.text(); // the exact bytes, before any JSON parsing
  let event: SubscriptionEvent;
  try {
    event = constructWebhookEvent<SubscriptionEvent>(raw, req.headers, process.env.POCKETSFLOW_WEBHOOK_SECRET ?? "");
  } catch {
    return new Response("Bad signature", { status: 400 });
  }

  const id = event.subscriptionCustomerId ?? event.subscription?.customerId;
  if (!id || !event.type.startsWith("customer.subscription.")) return Response.json({ ignored: true });

  const applied = applyOnce(event.id, (subs) => {
    const now = new Date().toISOString();
    const existing = subs[id];
    const userId = existing?.userId ?? event.clientReferenceId;
    if (!userId) return; // a subscription bought without your checkout route

    const base = existing ?? {
      id,
      userId,
      offerId: event.subscription?.id ?? "",
      status: "active",
      active: false,
      cancelAtPeriodEnd: false,
      updatedAt: now,
    };

    switch (event.type) {
      case "customer.subscription.created": // grant access
      case "customer.subscription.updated": // past_due, recovered, cancel scheduled ...
        subs[id] = {
          ...base,
          status: event.subscriptionCustomer?.status ?? event.status ?? base.status,
          active: event.subscriptionCustomer?.active ?? true,
          cancelAtPeriodEnd: event.subscriptionCustomer?.cancelAtPeriodEnd ?? false,
          portalUrl: event.portalUrl ?? base.portalUrl,
          updatedAt: now,
        };
        break;
      case "customer.subscription.pause": // charging stops, the buyer keeps access
        subs[id] = { ...base, status: "paused", updatedAt: now };
        break;
      case "customer.subscription.resumed":
        subs[id] = { ...base, status: "active", active: true, cancelAtPeriodEnd: false, updatedAt: now };
        break;
      case "customer.subscription.deleted": // revoke access
        subs[id] = { ...base, status: "canceled", active: false, updatedAt: now };
        break;
    }
  });

  return Response.json({ ok: true, applied });
}
