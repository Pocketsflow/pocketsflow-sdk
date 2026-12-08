import config from "@/credits.config.json";

export type Pack = { productId: string; name: string; price: number; credits: number };

/** Written by `npm run setup`: one Pocketsflow product per credit pack. */
export const PACKS: Pack[] = config.packs as Pack[];

export function packFor(productId: string | undefined | null): Pack | undefined {
  return PACKS.find((pack) => pack.productId === productId);
}
