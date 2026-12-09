import type { CheckoutSession } from "pocketsflow";
import { CHECKOUT_CANCELED_URL, CHECKOUT_SUCCESS_URL } from "../paths";
import { pocketsflowApi } from "./pocketsflowApi";

interface CreatePocketsflowCheckoutSessionArgs {
  productId: string;
  userId: string;
  userEmail: string;
}

/**
 * `productId` is a Pocketsflow product id (one-time payments, e.g. credits)
 * or a subscription offer id (subscriptions).
 *
 * The user id goes in `clientReferenceId`. Pocketsflow stores it on the
 * order and the subscription and sends it back on every webhook, so we
 * always know which user paid.
 */
export function createPocketsflowCheckoutSession({
  productId,
  userId,
  userEmail,
}: CreatePocketsflowCheckoutSessionArgs): Promise<CheckoutSession> {
  return pocketsflowApi.checkout.create({
    productId,
    clientReferenceId: userId,
    customerEmail: userEmail,
    successUrl: CHECKOUT_SUCCESS_URL,
    cancelUrl: CHECKOUT_CANCELED_URL,
  });
}
