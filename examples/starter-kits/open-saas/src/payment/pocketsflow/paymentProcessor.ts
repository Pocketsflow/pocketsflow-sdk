import type {
  CreateCheckoutSessionArgs,
  FetchCustomerPortalUrlArgs,
  PaymentProcessor,
} from "../paymentProcessor";
import { getPaymentProcessorPlanId } from "../paymentProcessorPlans";
import { hasActiveSubscription } from "../plans";
import {
  fetchUserPaymentProcessorUserId,
  updateUserPaymentProcessorUserId,
} from "../user";
import { createPocketsflowCheckoutSession } from "./checkoutUtils";
import { pocketsflowApi } from "./pocketsflowApi";
import { fetchPocketsflowSubscriptionState } from "./subscriptionState";
import { pocketsflowMiddlewareConfigFn, pocketsflowWebhook } from "./webhook";

/**
 * Pocketsflow has no customer object to create: the checkout carries your
 * user id (`clientReferenceId`) and Pocketsflow finds that user's
 * subscriptions by it. So the user id is the `paymentProcessorUserId`.
 */
export const pocketsflowPaymentProcessor: PaymentProcessor = {
  id: "pocketsflow",
  createCheckoutSession: async ({
    userId,
    userEmail,
    paymentPlan,
    prismaUserDelegate,
  }: CreateCheckoutSessionArgs) => {
    const paymentProcessorUserId = await fetchUserPaymentProcessorUserId(
      userId,
      prismaUserDelegate,
    );
    if (paymentProcessorUserId !== userId) {
      await updateUserPaymentProcessorUserId(
        { userId, paymentProcessorUserId: userId },
        prismaUserDelegate,
      );
    }

    const checkoutSession = await createPocketsflowCheckoutSession({
      productId: getPaymentProcessorPlanId(paymentPlan),
      userId,
      userEmail,
    });

    return {
      session: {
        kind: "redirect",
        id: checkoutSession.id,
        url: checkoutSession.url,
      },
    };
  },
  fetchCustomerPortalUrl: async ({
    userId,
    prismaUserDelegate,
  }: FetchCustomerPortalUrlArgs) => {
    const paymentProcessorUserId = await fetchUserPaymentProcessorUserId(
      userId,
      prismaUserDelegate,
    );
    if (!paymentProcessorUserId) {
      return null;
    }

    // Each subscription has its own self-service page (update card, cancel,
    // resume). We open the one that grants access, else the newest.
    const { subscribers } = await pocketsflowApi.subscribers.list({
      clientReferenceId: paymentProcessorUserId,
      pageSize: 100,
    });
    const usersSubscribers = subscribers.filter(
      (subscriber) => subscriber.clientReferenceId === paymentProcessorUserId,
    );
    const subscriber =
      usersSubscribers.find((subscriber) =>
        hasActiveSubscription({ subscriptionStatus: subscriber.status ?? null }),
      ) ?? usersSubscribers.at(0);

    return subscriber?.portalUrl ?? null;
  },
  fetchSubscriptionState: fetchPocketsflowSubscriptionState,
  webhook: pocketsflowWebhook,
  webhookMiddlewareConfigFn: pocketsflowMiddlewareConfigFn,
  fetchTotalRevenue: async () => {
    // Every payment: one-time orders, first subscription charges and renewals.
    // Amounts are in major units (29.99), in each payment's currency.
    let totalRevenue = 0;
    let page = 1;
    let hasMore = true;

    while (hasMore) {
      const { payments, pagination } = await pocketsflowApi.payments.list({
        page,
        pageSize: 100,
      });
      for (const payment of payments) {
        if (!payment.isRefunded) {
          totalRevenue += payment.amountBeforeTax ?? payment.amount ?? 0;
        }
      }
      hasMore = pagination.hasMore === true;
      page += 1;
    }

    return totalRevenue;
  },
};
