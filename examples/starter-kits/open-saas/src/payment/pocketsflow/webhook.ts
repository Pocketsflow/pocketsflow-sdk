import express from "express";
import { constructWebhookEvent, type WebhookEventPayload } from "pocketsflow";
import { env, type MiddlewareConfigFn, type PrismaClient } from "wasp/server";
import type { PaymentsWebhook } from "wasp/server/api";
import { UnhandledWebhookEventError } from "../errors";
import { findPaymentPlanIdByPaymentProcessorPlanId } from "../paymentProcessorPlans";
import { getPaymentPlanCreditsAmount } from "../plans";
import { processWebhookEventOnce } from "../processedWebhookEvent";
import { syncUserSubscription } from "../subscription";
import { recordUserPayment, updateUserPaymentProcessorUserId } from "../user";
import { pocketsflowApi } from "./pocketsflowApi";
import { fetchPocketsflowSubscriptionState } from "./subscriptionState";

/**
 * Pocketsflow signs the raw request body, so we need it unparsed.
 */
export const pocketsflowMiddlewareConfigFn: MiddlewareConfigFn = (
  middlewareConfig,
) => {
  middlewareConfig.delete("express.json");
  middlewareConfig.set(
    "express.raw",
    express.raw({ type: "application/json" }),
  );

  return middlewareConfig;
};

export const pocketsflowWebhook: PaymentsWebhook = async (
  request,
  response,
  context,
) => {
  try {
    const event = constructWebhookEvent<PocketsflowWebhookEvent>(
      request.body,
      request.headers,
      env.POCKETSFLOW_WEBHOOK_SECRET,
    );

    await handlePocketsflowEvent(
      event,
      context.entities.User,
      context.entities.ProcessedWebhookEvent,
    );
    return response.status(200).json({ received: true });
  } catch (error) {
    if (error instanceof UnhandledWebhookEventError) {
      // In development, it is likely that we will receive events that we are not handling.
      if (process.env.NODE_ENV === "development") {
        console.info("Unhandled Pocketsflow webhook event in development: ", error);
      } else if (process.env.NODE_ENV === "production") {
        console.error("Unhandled Pocketsflow webhook event in production: ", error);
      }

      // We must return a 2XX status code, otherwise Pocketsflow will keep retrying the event.
      return response.status(200).json({ error: error.message });
    }

    console.error("Pocketsflow webhook error: ", error);
    if (error instanceof Error) {
      return response.status(400).json({ error: error.message });
    } else {
      return response
        .status(500)
        .json({ error: "Error processing Pocketsflow webhook event" });
    }
  }
};

/**
 * Every event here must be selected on your Pocketsflow webhook.
 * See: https://docs.opensaas.sh/guides/payment-integrations/pocketsflow/
 */
const HANDLED_POCKETSFLOW_EVENT_TYPES = [
  // A one-time product was paid (e.g. a credits pack).
  "order.completed",
  // A subscription payment: the first charge and every renewal.
  "invoice.payment_succeeded",
  // The subscription changed. We fetch its current state on each of them.
  "customer.subscription.created",
  "customer.subscription.updated",
  "customer.subscription.deleted",
  "customer.subscription.pause",
  "customer.subscription.resumed",
] as const;

type HandledPocketsflowEventType =
  (typeof HANDLED_POCKETSFLOW_EVENT_TYPES)[number];

interface PocketsflowWebhookEvent extends WebhookEventPayload {
  // `order.completed` only.
  product?: { id: string };
  // Subscription events: the subscriber's id.
  subscriptionCustomerId?: string | null;
  customer?: { email?: string };
}

async function handlePocketsflowEvent(
  event: PocketsflowWebhookEvent,
  userDelegate: PrismaClient["user"],
  processedWebhookEventDelegate: PrismaClient["processedWebhookEvent"],
): Promise<void> {
  if (!isHandledPocketsflowEventType(event.type)) {
    throw new UnhandledWebhookEventError(event.type);
  }

  // Our checkout sets `clientReferenceId` to the user id, which is also the
  // user's `paymentProcessorUserId`. A sale without it was not made through
  // this app (e.g. from your Pocketsflow storefront), so we skip it, unless
  // it is a subscriber moved from Lemon Squeezy (see below).
  const userId =
    event.clientReferenceId ??
    (await linkMovedSubscriber(event, userDelegate));
  if (!userId) {
    throw new UnhandledWebhookEventError(`${event.type} without clientReferenceId`);
  }

  if (event.type === "order.completed" || event.type === "invoice.payment_succeeded") {
    // Payments can't be fetched again, so we record each one once.
    // Retries of the same event share its `id`.
    await processWebhookEventOnce(
      { paymentProcessorEventId: event.id, eventType: event.type },
      processedWebhookEventDelegate,
      () => handlePayment(event, userId, userDelegate),
    );
  }

  if (event.type !== "order.completed") {
    await syncUserSubscription(
      userId,
      fetchPocketsflowSubscriptionState,
      userDelegate,
    );
  }
}

/**
 * Subscribers moved from Lemon Squeezy with the Pocketsflow importer have no
 * user id yet. When their email matches a user, save the user id on the
 * subscriber, so this and every later event finds them by it.
 */
async function linkMovedSubscriber(
  event: PocketsflowWebhookEvent,
  userDelegate: PrismaClient["user"],
): Promise<string | null> {
  const subscriberId = event.subscriptionCustomerId;
  const email = event.customer?.email;
  if (!subscriberId || !email) {
    return null;
  }

  const user = await userDelegate.findUnique({ where: { email } });
  if (!user) {
    return null;
  }

  await pocketsflowApi.subscribers.update(subscriberId, {
    clientReferenceId: user.id,
  });
  if (user.paymentProcessorUserId !== user.id) {
    await updateUserPaymentProcessorUserId(
      { userId: user.id, paymentProcessorUserId: user.id },
      userDelegate,
    );
  }
  return user.id;
}

function isHandledPocketsflowEventType(
  eventType: string,
): eventType is HandledPocketsflowEventType {
  return (HANDLED_POCKETSFLOW_EVENT_TYPES as readonly string[]).includes(
    eventType,
  );
}

async function handlePayment(
  event: PocketsflowWebhookEvent,
  userId: string,
  userDelegate: PrismaClient["user"],
): Promise<void> {
  // Subscription payments grant no credits.
  const paymentPlanId =
    event.type === "order.completed" && event.product?.id
      ? findPaymentPlanIdByPaymentProcessorPlanId(event.product.id)
      : undefined;

  await recordUserPayment(
    {
      paymentProcessorUserId: userId,
      datePaid: new Date(event.created * 1000),
      numOfCreditsPurchased: paymentPlanId
        ? getPaymentPlanCreditsAmount(paymentPlanId)
        : 0,
    },
    userDelegate,
  );
}
