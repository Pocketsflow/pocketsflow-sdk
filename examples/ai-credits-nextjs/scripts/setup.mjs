// Creates the credit packs in your Pocketsflow account (in the API key's mode)
// and writes their product ids to credits.config.json. Safe to re-run: packs
// already in the file are kept.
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

// Edit these to your own packs. A $1-$5 starter pack converts first-time buyers;
// bigger packs give a better price per credit.
const PACKS = [
  { name: "Starter: 100 credits", price: 2.99, credits: 100 },
  { name: "Creator: 500 credits", price: 9.99, credits: 500 },
  { name: "Studio: 2,000 credits", price: 29.99, credits: 2000 },
];

const file = new URL("../credits.config.json", import.meta.url);
const config = JSON.parse(readFileSync(file, "utf8"));
const existing = new Map(config.packs.map((p) => [p.name, p]));

const packs = [];
for (const pack of PACKS) {
  if (existing.has(pack.name)) {
    packs.push({ ...existing.get(pack.name), price: pack.price, credits: pack.credits });
    console.log(`kept    ${pack.name}`);
    continue;
  }
  const product = await pocketsflow.products.create({
    name: pack.name,
    price: pack.price,
    description: `${pack.credits} credits, added to your account right after payment.`,
    published: true,
  });
  packs.push({ productId: product._id, ...pack });
  console.log(`created ${pack.name} -> ${product._id}`);
}
writeFileSync(file, JSON.stringify({ packs }, null, 2) + "\n");
console.log("wrote credits.config.json");

if (process.env.WEBHOOK_URL) {
  const hook = await pocketsflow.webhooks.create({
    url: process.env.WEBHOOK_URL,
    events: ["order.completed", "order.refunded"],
    description: "Credits ledger",
  });
  console.log(`webhook ${hook.id} created. Put its secret in .env:`);
  console.log(`POCKETSFLOW_WEBHOOK_SECRET=${hook.secret}`);
}
