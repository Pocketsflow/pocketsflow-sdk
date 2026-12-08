import config from "@/plans.config.json";

export type Plan = { offerId: string; key: string; name: string; price: number; frequency: "monthly" | "yearly" };

/** Written by `npm run setup`: one Pocketsflow subscription offer per billing period. */
export const PLANS: Plan[] = config.plans as Plan[];

export const planByOffer = (offerId?: string | null) => PLANS.find((p) => p.offerId === offerId);
export const planByKey = (key?: string | null) => PLANS.find((p) => p.key === key);
