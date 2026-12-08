// Plays a subscription's life against your local server with signed events,
// exactly as Pocketsflow sends them: created -> past_due -> recovered ->
// canceled. No tunnel or payment needed.
//
//   npm run dev                                   # in one terminal
//   npm run test-webhook -- <userId> [steps]      # steps: created,past_due,recovered,deleted
import { readFileSync } from "node:fs";
import { generateWebhookSignatureHeader } from "pocketsflow";

try { process.loadEnvFile(".env"); } catch {}
try { process.loadEnvFile(".env.local"); } catch {}

const [userId = "user_demo", steps = "created"] = process.argv.slice(2);
const secret = process.env.POCKETSFLOW_WEBHOOK_SECRET;
if (!secret) {
  console.error("Set POCKETSFLOW_WEBHOOK_SECRET in .env");
  process.exit(1);
}
const { plans } = JSON.parse(readFileSync(new URL("../plans.config.json", import.meta.url), "utf8"));
const offerId = plans[0]?.offerId ?? "offer_demo";
const url = `${process.env.APP_URL || "http://localhost:3000"}/api/pocketsflow/webhook`;
const subscriberId = `test_sub_${userId}`;

const state = {
  created: ["customer.subscription.created", { status: "active", active: true }],
  past_due: ["customer.subscription.updated", { status: "past_due", active: false }],
  recovered: ["customer.subscription.updated", { status: "active", active: true }],
  deleted: ["customer.subscription.deleted", null],
};

for (const step of steps.split(",")) {
  const [type, sc] = state[step] ?? [];
  if (!type) throw new Error(`Unknown step ${step}`);
  const body = JSON.stringify({
    id: `evt_test_${step}_${Date.now()}`,
    type,
    created: Math.floor(Date.now() / 1000),
    test: true,
    subscriptionCustomerId: subscriberId,
    subscription: { id: offerId, customerId: subscriberId },
    ...(sc && { subscriptionCustomer: { id: subscriberId, ...sc, cancelAtPeriodEnd: false, paused: false }, status: sc.status }),
    ...(sc && { portalUrl: `https://app.pocketsflow.com/portal/${offerId}/${subscriberId}` }),
    clientReferenceId: userId,
    customer: { email: "buyer@example.com" },
    metadata: {},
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
