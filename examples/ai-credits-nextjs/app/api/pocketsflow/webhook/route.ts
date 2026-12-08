import { constructWebhookEvent, type WebhookEventPayload } from "pocketsflow";
import { grantCredits, revokeCredits } from "@/lib/ledger";
import { packFor } from "@/lib/packs";

type OrderEvent = WebhookEventPayload & {
  product?: { id: string };
  order?: { id: string };
  customer?: { email?: string };
};

/**
 * Developers -> Webhooks: point an endpoint at /api/pocketsflow/webhook
 * with the events order.completed and order.refunded.
 */
export async function POST(req: Request) {
  const raw = await req.text(); // the exact bytes, before any JSON parsing
  let event: OrderEvent;
  try {
    event = constructWebhookEvent<OrderEvent>(raw, req.headers, process.env.POCKETSFLOW_WEBHOOK_SECRET ?? "");
  } catch {
    return new Response("Bad signature", { status: 400 });
  }

  const orderId = event.order?.id;
  if (!orderId) return Response.json({ ignored: true });

  if (event.type === "order.completed") {
    const userId = event.clientReferenceId; // null for a sale made without your checkout route
    const pack = packFor(event.product?.id);
    if (!userId || !pack) return Response.json({ ignored: true });
    const added = grantCredits(orderId, userId, pack.credits);
    return Response.json({ ok: true, added: added ? pack.credits : 0 });
  }
  if (event.type === "order.refunded") {
    // Keyed on the order alone: the grant row knows the user and the credits.
    const removed = revokeCredits(orderId);
    return Response.json({ ok: true, removed });
  }
  return Response.json({ ignored: true });
}
