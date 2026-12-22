import { catalog, type Every, findProduct, type Product } from "./catalog";
import { db } from "./db";

/** What this user has paid for. */
export async function billingFor(userId: string) {
  const [subscriptions, purchases, wallet] = await Promise.all([
    db.selectFrom("subscriptions").selectAll().where("userId", "=", userId).orderBy("createdAt", "desc").execute(),
    db.selectFrom("purchases").selectAll().where("userId", "=", userId).orderBy("createdAt", "desc").execute(),
    db.selectFrom("credits").select("balance").where("userId", "=", userId).executeTakeFirst(),
  ]);
  const subscription = subscriptions.find((s) => s.active === 1);
  // A plan that can come back: a failed card, or a pause. It gives no access.
  const stalled = subscription ? undefined : subscriptions.find((s) => ["past_due", "unpaid", "paused"].includes(s.status));
  const owned = purchases.filter((p) => !p.refunded && ["one-time", "license"].includes(findProduct(p.product)?.type ?? ""));
  return {
    subscription,
    stalled,
    subscriptions,
    purchases,
    credits: wallet?.balance ?? 0,
    /** True with an active plan, or something bought once. Check this before paid work. */
    paid: !!subscription || owned.length > 0,
  };
}

export async function hasPaid(userId: string): Promise<boolean> {
  return (await billingFor(userId)).paid;
}

/** Takes credits for one piece of work. False when the balance is too low, and nothing is taken. */
export async function spendCredits(userId: string, amount: number): Promise<boolean> {
  const result = await db
    .updateTable("credits")
    .set((eb) => ({ balance: eb("balance", "-", amount) }))
    .where("userId", "=", userId)
    .where("balance", ">=", amount)
    .executeTakeFirst();
  return Number(result.numUpdatedRows) === 1;
}

/** A paid order. The order id makes a repeated webhook add nothing. */
export async function recordPurchase(order: {
  id: string;
  userId: string;
  product: Product;
  amount: number;
  currency: string;
  licenseKey?: string;
  card?: string;
}): Promise<void> {
  const credits = order.product.type === "credits" ? order.product.credits : 0;
  await db.transaction().execute(async (tx) => {
    const added = await tx
      .insertInto("purchases")
      .values({
        id: order.id,
        userId: order.userId,
        product: order.product.key,
        amount: Math.round(order.amount),
        currency: order.currency,
        credits,
        licenseKey: order.licenseKey ?? null,
        card: order.card ?? null,
        refunded: 0,
        createdAt: new Date().toISOString(),
      })
      .onConflict((oc) => oc.column("id").doNothing())
      .executeTakeFirst();
    if (!credits || Number(added.numInsertedOrUpdatedRows) !== 1) return;
    await tx
      .insertInto("credits")
      .values({ userId: order.userId, balance: credits })
      .onConflict((oc) => oc.column("userId").doUpdateSet((eb) => ({ balance: eb("credits.balance", "+", credits) })))
      .execute();
  });
  if (order.product.type === "subscription") await matchRefunds(order.userId);
}

/** Takes the access or the credits back, once. The balance never goes below 0. */
export async function refundPurchase(refund: { id: string; userId?: string; product?: Product; currency: string }): Promise<void> {
  await db.transaction().execute(async (tx) => {
    const find = () => tx.selectFrom("purchases").selectAll().where("id", "=", refund.id).executeTakeFirst();
    let order = await find();
    if (!order) {
      // The refund came first. Remember it, so the order adds nothing when it arrives.
      if (!refund.userId || !refund.product) return;
      const added = await tx
        .insertInto("purchases")
        .values({
          id: refund.id,
          userId: refund.userId,
          product: refund.product.key,
          amount: 0,
          currency: refund.currency,
          credits: 0,
          licenseKey: null,
          card: null,
          refunded: 1,
          createdAt: new Date().toISOString(),
        })
        .onConflict((oc) => oc.column("id").doNothing())
        .executeTakeFirst();
      if (Number(added.numInsertedOrUpdatedRows) === 1) return;
      // The order was saved in the same moment: take that one back.
      order = await find();
      if (!order) return;
    }
    const changed = await tx.updateTable("purchases").set({ refunded: 1 }).where("id", "=", order.id).where("refunded", "=", 0).executeTakeFirst();
    if (!order.credits || Number(changed.numUpdatedRows) !== 1) return;
    // One statement on the balance as it is now, so a credit spent at the same moment stays spent.
    await tx
      .updateTable("credits")
      .set((eb) => ({
        balance: eb.case().when("balance", ">", order.credits).then(eb("balance", "-", order.credits)).else(0).end(),
      }))
      .where("userId", "=", order.userId)
      .execute();
  });
}

/** A refunded charge of a plan. The event id makes a repeated webhook change nothing. */
export async function refundPlanPayment(refund: { event: string; userId: string; amount: number }): Promise<void> {
  await db
    .insertInto("refunds")
    .values({ id: refund.event, userId: refund.userId, amount: Math.round(refund.amount), purchase: null, createdAt: new Date().toISOString() })
    .onConflict((oc) => oc.column("id").doNothing())
    .execute();
  await matchRefunds(refund.userId);
}

/**
 * A refund doesn't say which charge it takes back: it is the newest one of that amount.
 * This runs after a refund and after a charge, so the two can come in any order.
 */
async function matchRefunds(userId: string): Promise<void> {
  const plans = catalog.products.filter((p) => p.type === "subscription").map((p) => p.key);
  if (!plans.length) return;
  // One that waits longer than a day was for a charge from before this app: it must not take the next renewal.
  const waiting = await db
    .selectFrom("refunds")
    .selectAll()
    .where("userId", "=", userId)
    .where("purchase", "is", null)
    .where("createdAt", ">", new Date(Date.now() - 86_400_000).toISOString())
    .orderBy("createdAt")
    .execute();
  for (const refund of waiting) {
    // Two webhooks at once can want the same charge. Then the loser looks again.
    let again = true;
    while (again) {
      again = await db.transaction().execute(async (tx) => {
        // Holds this refund, so nobody else matches it in the meantime.
        const held = await tx.updateTable("refunds").set({ amount: refund.amount }).where("id", "=", refund.id).where("purchase", "is", null).executeTakeFirst();
        if (Number(held.numUpdatedRows) !== 1) return false;
        const payment = await tx
          .selectFrom("purchases")
          .select("id")
          .where("userId", "=", userId)
          .where("product", "in", plans)
          .where("amount", "=", refund.amount)
          .where("refunded", "=", 0)
          .orderBy("createdAt", "desc")
          .executeTakeFirst();
        if (!payment) return false;
        const taken = await tx.updateTable("purchases").set({ refunded: 1 }).where("id", "=", payment.id).where("refunded", "=", 0).executeTakeFirst();
        if (Number(taken.numUpdatedRows) !== 1) return true;
        await tx.updateTable("refunds").set({ purchase: payment.id }).where("id", "=", refund.id).execute();
        return false;
      });
    }
  }
}

/** Keeps a subscription in step with Pocketsflow. An event older than the last one is ignored. */
export async function saveSubscription(sub: {
  id: string;
  userId?: string;
  product: Product;
  every: Every;
  offer: string;
  status: string;
  active: boolean;
  cancelAtPeriodEnd: boolean;
  portalUrl?: string;
  eventAt: number;
}): Promise<void> {
  await db.transaction().execute(async (tx) => {
    const known = await tx.selectFrom("subscriptions").selectAll().where("id", "=", sub.id).executeTakeFirst();
    const userId = known?.userId ?? sub.userId;
    if (!userId) return;
    const row = {
      userId,
      product: sub.product.key,
      every: sub.every,
      offer: sub.offer,
      status: sub.status,
      active: sub.active ? 1 : 0,
      cancelAtPeriodEnd: sub.cancelAtPeriodEnd ? 1 : 0,
      portalUrl: sub.portalUrl ?? null,
      eventAt: sub.eventAt,
    };
    await tx
      .insertInto("subscriptions")
      .values({ id: sub.id, ...row, createdAt: new Date().toISOString() })
      // The database compares the times, so two events at once can't end in the older state.
      .onConflict((oc) =>
        oc
          .column("id")
          .doUpdateSet((eb) => ({ ...row, portalUrl: eb.fn.coalesce("excluded.portalUrl", "subscriptions.portalUrl") }))
          .where("subscriptions.eventAt", "<=", sub.eventAt),
      )
      .execute();
  });
}
