import type { Subscriber } from "pocketsflow";
import { findPaymentPlanIdByPaymentProcessorPlanId } from "../paymentProcessorPlans";
import { SubscriptionStatus } from "../plans";
import {
  type FetchSubscriptionState,
  selectCurrentSubscriptionState,
  type SubscriptionState,
} from "../subscription";
import { pocketsflowApi } from "./pocketsflowApi";

/**
 * The payment processor user id is your own user id: it is the
 * `clientReferenceId` we pass to every checkout, so Pocketsflow can list
 * that user's subscriptions (newest first) without a customer object.
 */
export const fetchPocketsflowSubscriptionState: FetchSubscriptionState = async (
  userId,
) => {
  const { subscribers } = await pocketsflowApi.subscribers.list({
    clientReferenceId: userId,
    pageSize: 100,
  });

  return selectCurrentSubscriptionState(
    subscribers
      // Only this user's subscriptions, even if an older API ignored the filter.
      .filter((subscriber) => subscriber.clientReferenceId === userId)
      .map(getSubscriptionState),
  );
};

function getSubscriptionState(
  subscriber: Subscriber,
): SubscriptionState | null {
  const status = getOpenSaasSubscriptionStatus(subscriber);
  const paymentPlanId =
    subscriber.subscriptionId &&
    findPaymentPlanIdByPaymentProcessorPlanId(subscriber.subscriptionId);
  if (!status || !paymentPlanId) {
    return null;
  }

  return {
    status,
    paymentPlanId,
    currentPeriodEnd: subscriber.currentPeriodEnd
      ? new Date(subscriber.currentPeriodEnd)
      : null,
    cancelAtPeriodEnd: subscriber.cancelAtPeriodEnd ?? false,
  };
}

function getOpenSaasSubscriptionStatus(
  subscriber: Subscriber,
): SubscriptionStatus | null {
  // Payment collection is paused: no charges, and the plan's access is
  // up to you. Open SaaS treats paused as no access.
  if (subscriber.paused) {
    return SubscriptionStatus.Paused;
  }
  return subscriber.status
    ? pocketsflowToOpenSaasSubscriptionStatus[subscriber.status] ?? null
    : null;
}

const pocketsflowToOpenSaasSubscriptionStatus: Record<
  NonNullable<Subscriber["status"]>,
  SubscriptionStatus | null
> = {
  trialing: SubscriptionStatus.Trialing,
  active: SubscriptionStatus.Active,
  past_due: SubscriptionStatus.PastDue,
  paused: SubscriptionStatus.Paused,
  canceled: SubscriptionStatus.Canceled,
  unpaid: SubscriptionStatus.Canceled,
  refunded: SubscriptionStatus.Canceled,
  // A one-off charge on a subscription offer, never a running subscription.
  succeeded: null,
  // The first payment failed, so the subscription never started.
  incomplete: null,
  incomplete_expired: null,
};
