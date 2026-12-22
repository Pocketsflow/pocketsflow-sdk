import json from "@/pocketsflow.json";

export type Every = "monthly" | "yearly";
export type Mode = "test" | "live";

/** The ids of one product, written by `npm run setup`. */
type Ids = Partial<Record<Every | "once", string>>;

type Base = {
  key: string;
  name: string;
  description?: string;
  features?: string[];
  ids: Record<Mode, Ids>;
  /** Plans whose price changed: people who joined on the old price keep it. */
  old?: Record<string, Every>;
};

export type Subscription = Base & { type: "subscription"; price: Partial<Record<Every, number>>; trialDays?: number };
export type Credits = Base & { type: "credits"; price: number; credits: number };
export type OneTime = Base & { type: "one-time"; price: number };
export type License = Base & { type: "license"; price: number; devices: number };
export type Product = Subscription | Credits | OneTime | License;

export type Catalog = { name: string; tagline: string; currency: string; products: Product[] };

/** What you sell. Edit pocketsflow.json, then run `npm run setup`. */
export const catalog = json as unknown as Catalog;

export const mode = (): Mode => (process.env.POCKETSFLOW_API_KEY?.startsWith("pk_live_") ? "live" : "test");

export const appUrl = () => (process.env.APP_URL || "http://localhost:3000").replace(/\/$/, "");

export const findProduct = (key: string): Product | undefined => catalog.products.find((p) => p.key === key);

/** The product behind an id from a webhook. */
export function productForId(id: string | undefined): { product: Product; every?: Every } | undefined {
  if (!id) return undefined;
  for (const product of catalog.products) {
    if (product.old?.[id]) return { product, every: product.old[id] };
    for (const ids of Object.values(product.ids)) {
      const match = Object.entries(ids).find(([, value]) => value === id);
      if (match) return { product, every: match[0] === "once" ? undefined : (match[0] as Every) };
    }
  }
  return undefined;
}

export function money(amount: number, currency = catalog.currency): string {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency,
    minimumFractionDigits: Number.isInteger(amount) ? 0 : 2,
  }).format(amount);
}
