// Creates your products from pocketsflow.json in your Pocketsflow account and
// writes their ids back to that file. Run it again after you change a name, a
// price or add a product: what exists is updated, never doubled.
//
//   npm run setup
//
// The key decides the mode: pk_test_... makes test products, pk_live_... real ones.
import { readFileSync, writeFileSync } from "node:fs";
import { Pocketsflow } from "pocketsflow";

for (const name of [".env.local", ".env"]) {
  try {
    process.loadEnvFile(name);
  } catch {}
}

const apiKey = process.env.POCKETSFLOW_API_KEY;
if (!apiKey?.startsWith("pk_")) {
  console.error("No POCKETSFLOW_API_KEY in .env yet. Run: npx pocketsflow login --test");
  process.exit(1);
}
const mode = apiKey.startsWith("pk_live_") ? "live" : "test";
const pocketsflow = new Pocketsflow({ apiKey, baseUrl: process.env.POCKETSFLOW_API_URL || undefined });

const file = new URL("../pocketsflow.json", import.meta.url);
const catalog = JSON.parse(readFileSync(file, "utf8"));
// Saved after every product, so a stop halfway never makes one twice.
const save = () => writeFileSync(file, `${JSON.stringify(catalog, null, 2)}\n`);

const account = await pocketsflow.users.me();
if (account.currency) catalog.currency = account.currency.toUpperCase();

const appUrl = process.env.APP_URL ?? "";
// Only a clear "not found" makes a new one: after any other error the old id has to stay.
const gone = (error) => {
  if (error.status === 404) return undefined;
  throw error;
};
const say = (what, name, price, every) => console.log(`${what} ${name}, ${price} ${catalog.currency}${every ? ` ${every}` : ""}`);

for (const product of catalog.products) {
  product.ids ??= {};
  const ids = (product.ids[mode] ??= {});

  if (product.type === "subscription") {
    for (const every of ["monthly", "yearly"]) {
      const price = product.price[every];
      if (price === undefined) continue;
      const both = product.price.monthly !== undefined && product.price.yearly !== undefined;
      const name = both ? `${product.name} (${every})` : product.name;
      if (ids[every]) {
        const offer = await pocketsflow.subscriptionOffers.get(ids[every]).catch(gone);
        const same =
          offer &&
          offer.name === name &&
          (offer.description ?? "") === (product.description ?? "") &&
          Number(offer.price) === price &&
          Number(offer.trialPeriod ?? 0) === (product.trialDays ?? 0);
        if (same) {
          say("Kept", product.name, price, every);
          continue;
        }
        // An offer can't be edited, so a change makes a new one. People who joined on the old one keep it.
        product.old = { ...product.old, [ids[every]]: every };
      }
      const offer = await pocketsflow.subscriptionOffers.create({
        name,
        price,
        frequency: every,
        published: true,
        ...(product.description ? { description: product.description } : {}),
        ...(product.trialDays ? { trialPeriod: product.trialDays } : {}),
        // The "back" link of the page where people manage their plan.
        ...(appUrl.startsWith("https://") ? { redirectBackUrl: `${appUrl}/billing` } : {}),
      });
      ids[every] = offer._id;
      save();
      say("Created", product.name, price, every);
    }
    continue;
  }

  const fields = {
    name: product.name,
    price: product.price,
    description:
      product.description ??
      { credits: `${product.credits} credits, added right after you pay.`, license: "A license key, right after you pay.", "one-time": "Pay once, keep it." }[product.type],
    published: true,
    ...(product.type === "license" ? { licenseKeys: { enabled: true, activationLimit: product.devices } } : {}),
  };
  const known = ids.once && (await pocketsflow.products.get(ids.once).catch(gone));
  if (known) await pocketsflow.products.update(ids.once, fields);
  else ids.once = (await pocketsflow.products.create(fields))._id;
  save();
  say(known ? "Updated" : "Created", product.name, product.price);
}

save();
console.log(`Done, in ${mode} mode. The ids are in pocketsflow.json.`);
