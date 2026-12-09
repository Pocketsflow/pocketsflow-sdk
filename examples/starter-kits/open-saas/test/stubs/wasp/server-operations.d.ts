import type { PrismaClient, User } from "@prisma/client";
type Ctx = { user?: User; entities: { User: PrismaClient["user"] } };
export type GenerateCheckoutSession<I, O> = (args: I, context: Ctx) => Promise<O>;
export type GetCustomerPortalUrl<I, O> = (args: I, context: Ctx) => Promise<O>;
export type SyncUserSubscriptionAfterCheckout<I, O> = (args: I, context: Ctx) => Promise<O>;
