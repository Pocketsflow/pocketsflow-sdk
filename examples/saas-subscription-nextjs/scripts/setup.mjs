// Creates the Pro plan (monthly + yearly subscription offers) in your
// Pocketsflow account, in the API key's mode, and writes their ids to
// plans.config.json. Safe to re-run: plans already in the file are kept.
//
//   npm run setup
//   WEBHOOK_URL=https://yourapp.com/api/pocketsflow/webhook npm run setup   # also registers the webhook
import { readFileSync, writeFileSync } from "node:fs";
import { Pocketsflow } from "pocketsflow";

try { process.loadEnvFile(".env"); } catch {}
try { process.loadEnvFile(".env.local"); } catch {}

const apiKey = process.env.POCKETSFLOW_API_KEY;
if (!apiKey?.startsWith("pk_")) {
  console.error("Set POCKETSFLOW_API_KEY in .env (Developers -> API keys, pk_test_... first).");
  process.exit(1);
}
const pocketsflow = new Pocketsflow({ apiKey, baseUrl: process.env.POCKETSFLOW_API_URL || undefined });
const appUrl = process.env.APP_URL || "http://localhost:3000";

// Edit these to your own plans. Prices are in USD; buyers can see their local
// currency when you turn it on in Settings -> Checkout.
const PLANS = [
  { key: "pro-monthly", name: "Pro (monthly)", price: 19, frequency: "monthly" },
  { key: "pro-yearly", name: "Pro (yearly)", price: 190, frequency: "yearly" },
];

const file = new URL("../plans.config.json", import.meta.url);
const config = JSON.parse(readFileSync(file, "utf8"));
const existing = new Map(config.plans.map((p) => [p.key, p]));

const plans = [];
for (const plan of PLANS) {
  if (existing.has(plan.key)) {
    plans.push({ ...existing.get(plan.key), name: plan.name, price: plan.price });
    console.log(`kept    ${plan.name}`);
    continue;
  }
  const offer = await pocketsflow.subscriptionOffers.create({
    name: plan.name,
    price: plan.price,
    frequency: plan.frequency,
    published: true,
    // The billing portal's "back to app" link. Must be a public https URL.
    ...(appUrl.startsWith("https://") ? { redirectBackUrl: appUrl } : {}),
  });
  plans.push({ offerId: offer._id, ...plan });
  console.log(`created ${plan.name} -> ${offer._id}`);
}
writeFileSync(file, JSON.stringify({ plans }, null, 2) + "\n");
console.log("wrote plans.config.json");

if (process.env.WEBHOOK_URL) {
  const hook = await pocketsflow.webhooks.create({
    url: process.env.WEBHOOK_URL,
    events: [
      "customer.subscription.created",
      "customer.subscription.updated",
      "customer.subscription.deleted",
      "customer.subscription.pause",
      "customer.subscription.resumed",
    ],
    description: "SaaS access",
  });
  console.log(`webhook ${hook.id} created. Put its secret in .env:`);
  console.log(`POCKETSFLOW_WEBHOOK_SECRET=${hook.secret}`);
}
