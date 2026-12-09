// Pocketsflow for ShipFast: drop-in for libs/stripe.js (or libs/lemonsqueezy.js).
// Pocketsflow is a Merchant of Record: it charges the buyer, files sales tax
// and VAT, and sends you webhooks. Docs: https://docs.pocketsflow.com
import { Pocketsflow } from "pocketsflow";

let client;

/** One client per server process. A pk_test_ key never charges a real card. */
export function pocketsflow() {
  client ??= new Pocketsflow({
    apiKey: process.env.POCKETSFLOW_API_KEY,
    // Leave unset. Only used to point at another API (e.g. staging).
    baseUrl: process.env.POCKETSFLOW_API_URL || undefined,
  });
  return client;
}

/**
 * Same contract as ShipFast's createCheckout(): returns the hosted checkout
 * URL. `productId` is a Pocketsflow product id (one-time payment) or a
 * subscription offer id (subscription): Pocketsflow knows which one it is,
 * so there is no `mode`. `clientReferenceId` is your user id: it comes back
 * on every webhook, so the payment always lands on the right user.
 */
export async function createCheckout({
  productId,
  successUrl,
  cancelUrl,
  clientReferenceId,
  user,
  couponId,
}) {
  const session = await pocketsflow().checkout.create({
    productId,
    successUrl,
    cancelUrl,
    ...(clientReferenceId && { clientReferenceId: String(clientReferenceId) }),
    ...(user?.email && { customerEmail: user.email }),
    ...(couponId && { discountCode: couponId }),
  });
  return session.url;
}

/**
 * Same contract as ShipFast's createCustomerPortal(): returns the link where
 * the buyer updates their card, cancels or resumes. Pocketsflow has one
 * self-service page per subscription; we open the user's active one, else
 * their newest. Returns null when the user never subscribed.
 */
export async function createCustomerPortal({ clientReferenceId }) {
  const id = String(clientReferenceId);
  const { subscribers } = await pocketsflow().subscribers.list({
    clientReferenceId: id,
    pageSize: 100,
  });
  // Guard: only this user's subscriptions, even if an older API ignored the filter.
  const mine = subscribers.filter((s) => s.clientReferenceId === id);
  const current = mine.find((s) => s.active) ?? mine[0];
  return current?.portalUrl ?? null;
}

/**
 * Subscribers moved from Lemon Squeezy (or bought from your storefront) have
 * no user id yet. Once the webhook has found the user by email, save it on
 * the subscriber: the billing portal and every later webhook then find them
 * by id. Safe to call on every event; it only writes when it's missing.
 */
export async function linkSubscriberToUser(access, userId) {
  if (access.userId || !access.customerId) return;
  await pocketsflow().subscribers.update(access.customerId, {
    clientReferenceId: String(userId),
  });
}

/**
 * What a webhook event means for ShipFast's `hasAccess` model. Returns null
 * for events that don't change access.
 *
 *   userId      your user id (the checkout's clientReferenceId), when set
 *   email       the buyer's email, to find or create the user otherwise
 *   customerId  Pocketsflow subscriber id (subscriptions only), saved on the
 *               user like ShipFast saves Stripe's customer id
 *   priceId     the product or subscription offer id that was bought
 *   hasAccess   what the user should have now
 */
export function accessFromEvent(event) {
  const base = {
    userId: event.clientReferenceId ?? null,
    email: event.customer?.email ?? null,
    customerId: event.subscriptionCustomerId ?? event.subscription?.customerId ?? null,
  };

  switch (event.type) {
    // One-time payment (ShipFast's default "lifetime" deal).
    case "order.completed":
      return { ...base, customerId: null, priceId: event.product?.id ?? null, hasAccess: true };
    // A refund takes the purchase back.
    case "order.refunded":
      return { ...base, customerId: null, priceId: event.product?.id ?? null, hasAccess: false };
    // Subscription activated, or changed (past_due, recovered, cancel
    // scheduled...). `active` is the access decision.
    case "customer.subscription.created":
    case "customer.subscription.updated":
      return {
        ...base,
        priceId: event.subscription?.id ?? null,
        hasAccess: event.subscriptionCustomer?.active ?? event.status === "active",
      };
    case "customer.subscription.resumed":
      return { ...base, priceId: event.subscription?.id ?? null, hasAccess: true };
    // Subscription ended: revoke.
    case "customer.subscription.deleted":
      return { ...base, priceId: event.subscription?.id ?? null, hasAccess: false };
    // `customer.subscription.pause` stops charging but the buyer keeps access.
    default:
      return null;
  }
}
