// Sends signed Pocketsflow events to your local ShipFast app, exactly as
// Pocketsflow signs them. No tunnel or payment needed.
//
//   npm run dev                                              # in one terminal
//   node send-test-webhook.mjs <userId> <productId> [steps]  # steps: order,refund,sub,past_due,deleted
//
// Needs POCKETSFLOW_WEBHOOK_SECRET in .env.local (any value works locally).
import { generateWebhookSignatureHeader } from "pocketsflow";

try { process.loadEnvFile(".env.local"); } catch {}
try { process.loadEnvFile(".env"); } catch {}

const [userId, productId, steps = "order"] = process.argv.slice(2);
const secret = process.env.POCKETSFLOW_WEBHOOK_SECRET;
if (!userId || !productId || !secret) {
  console.error("Usage: node send-test-webhook.mjs <userId> <productId> [steps], with POCKETSFLOW_WEBHOOK_SECRET set");
  process.exit(1);
}
const url = `${process.env.APP_URL || "http://localhost:3000"}/api/webhook/pocketsflow`;
const sc = `test_sub_${userId}`;
const sub = (active, status) => ({
  subscriptionCustomerId: sc,
  subscription: { id: productId, customerId: sc },
  subscriptionCustomer: { id: sc, status, active, cancelAtPeriodEnd: false, paused: false },
  status,
});

const events = {
  order: ["order.completed", { product: { id: productId }, order: { id: `order_${Date.now()}` } }],
  refund: ["order.refunded", { product: { id: productId }, order: { id: "order_test" } }],
  sub: ["customer.subscription.created", sub(true, "active")],
  past_due: ["customer.subscription.updated", sub(false, "past_due")],
  deleted: ["customer.subscription.deleted", { subscriptionCustomerId: sc, subscription: { id: productId, customerId: sc } }],
};

for (const step of steps.split(",")) {
  const [type, payload] = events[step] ?? [];
  if (!type) throw new Error(`Unknown step ${step}`);
  const body = JSON.stringify({
    id: `evt_test_${step}_${Date.now()}`,
    type,
    created: Math.floor(Date.now() / 1000),
    test: true,
    clientReferenceId: userId,
    customer: { email: "buyer@example.com" },
    metadata: {},
    ...payload,
  });
  const res = await fetch(url, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "x-pocketsflow-event": type,
      "x-pocketsflow-signature-v2": generateWebhookSignatureHeader(body, secret),
    },
    body,
  });
  console.log(step, type, res.status, await res.text());
}
