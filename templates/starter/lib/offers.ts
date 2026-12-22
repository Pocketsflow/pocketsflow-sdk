import type { Offer } from "@/components/pricing";
import { catalog, money, type Product } from "./catalog";

const DEVICES = (n: number) => (n === 1 ? "1 device" : `${n} devices`);

/** The pricing cards, written from pocketsflow.json. */
export function offers(products: Product[] = catalog.products): Offer[] {
  return products.map((product): Offer => {
    const base = { key: product.key, name: product.name };
    if (product.type === "subscription") {
      const trial = product.trialDays ? `${product.trialDays} days free, then ` : "";
      const { monthly, yearly } = product.price;
      return {
        ...base,
        description: product.description ?? (trial ? `Try it free for ${product.trialDays} days.` : "Cancel any time."),
        features: product.features ?? ["Everything, no limits", "Cancel any time"],
        prices: {
          ...(monthly !== undefined ? { monthly: { amount: money(monthly), note: "per month" } } : {}),
          ...(yearly !== undefined ? { yearly: { amount: money(yearly), note: "per year" } } : {}),
        },
        action: trial ? "Start free trial" : `Get ${product.name}`,
      };
    }
    const once = (note: string) => ({ once: { amount: money(product.price), note } });
    if (product.type === "credits") {
      const credits = product.credits.toLocaleString("en-US");
      return {
        ...base,
        description: product.description ?? (product.name.includes(credits) ? "Ready right after you pay." : `${credits} credits, ready right after you pay.`),
        features: product.features ?? [`${credits} credits`, "They don't expire", "No subscription"],
        prices: once("one payment"),
        action: "Buy credits",
      };
    }
    if (product.type === "license") {
      return {
        ...base,
        description: product.description ?? "Your license key, right after you pay.",
        features: product.features ?? [`Works on ${DEVICES(product.devices)}`, "Yours to keep", "Move it to a new device any time"],
        prices: once("one payment"),
        action: "Buy a license",
      };
    }
    return {
      ...base,
      description: product.description ?? "Pay once, keep it.",
      features: product.features ?? ["Full access", "Yours to keep", "No subscription"],
      prices: once("one payment"),
      action: `Get ${product.name}`,
    };
  });
}

export const sellsPlans = catalog.products.some((p) => p.type === "subscription");
export const sellsCredits = catalog.products.some((p) => p.type === "credits");
