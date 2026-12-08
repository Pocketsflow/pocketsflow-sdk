// Sends a signed order.completed (then optionally order.refunded) to your
// local server, exactly as Pocketsflow would, so you can test the ledger
// without a tunnel or a payment.
//
//   npm run dev                                  # in one terminal
//   npm run test-webhook -- <userId> [refund]    # in another (userId: the demo_user cookie)
import { readFileSync } from "node:fs";
import { generateWebhookSignatureHeader } from "pocketsflow";

try { process.loadEnvFile(".env"); } catch {}
try { process.loadEnvFile(".env.local"); } catch {}

const [userId = "user_demo", refund] = process.argv.slice(2);
const secret = process.env.POCKETSFLOW_WEBHOOK_SECRET;
if (!secret) {
  console.error("Set POCKETSFLOW_WEBHOOK_SECRET in .env");
  process.exit(1);
}
const { packs } = JSON.parse(readFileSync(new URL("../credits.config.json", import.meta.url), "utf8"));
if (!packs.length) {
  console.error("No packs yet: run npm run setup first.");
  process.exit(1);
}
const url = `${process.env.APP_URL || "http://localhost:3000"}/api/pocketsflow/webhook`;
const orderId = `test_order_${Date.now()}`;

async function send(type) {
  const body = JSON.stringify({
    id: `evt_test_${type}_${orderId}`,
    type,
    created: Math.floor(Date.now() / 1000),
    test: true,
    clientReferenceId: userId,
    product: { id: packs[0].productId, variantId: null },
    order: { id: orderId },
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
  console.log(type, res.status, await res.text());
}

await send("order.completed");
await send("order.completed"); // a retry: must add nothing
if (refund) await send("order.refunded");
