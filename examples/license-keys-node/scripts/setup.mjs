// Creates the product with license keys on (3 devices per key) and writes its
// id to license.config.json. Needs an API key; your shipped app does not.
//   npm run setup
import { readFileSync, writeFileSync } from "node:fs";
import { Pocketsflow } from "pocketsflow";

try { process.loadEnvFile(".env"); } catch {}

const apiKey = process.env.POCKETSFLOW_API_KEY;
if (!apiKey?.startsWith("pk_")) {
  console.error("Set POCKETSFLOW_API_KEY in .env (Developers -> API keys, pk_test_... first).");
  process.exit(1);
}
const pocketsflow = new Pocketsflow({ apiKey, baseUrl: process.env.POCKETSFLOW_API_URL || undefined });

const file = new URL("../license.config.json", import.meta.url);
const config = JSON.parse(readFileSync(file, "utf8"));
if (config.productId) {
  console.log(`kept ${config.productId}`);
  process.exit(0);
}
const product = await pocketsflow.products.create({
  name: "My App (lifetime license)",
  price: 29,
  description: "One license key, up to 3 devices.",
  licenseKeys: { enabled: true, activationLimit: 3 },
  published: true,
});
writeFileSync(file, JSON.stringify({ productId: product._id }, null, 2) + "\n");
console.log(`created ${product._id} with license keys on. Wrote license.config.json.`);
const session = await pocketsflow.checkout.create({ productId: product._id });
console.log(`Test checkout: ${session.url}`);
