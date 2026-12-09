# Pocketsflow for Open SaaS

A payment processor for [Open SaaS](https://github.com/wasp-lang/open-saas)
(Wasp), next to its Stripe, Lemon Squeezy, Polar and Paddle ones. Leaving
Lemon Squeezy before it stops taking payments on 31 March 2027? This is a
drop-in swap: same plans, same `User` fields, same pricing and account pages.

Pocketsflow is a Merchant of Record like Lemon Squeezy: it collects and pays
sales tax and VAT for you.

## Add it to your app (5 minutes)

1. Copy `src/payment/pocketsflow/` into your app's `src/payment/`:

   ```sh
   npx degit Pocketsflow/pocketsflow-sdk/examples/starter-kits/open-saas/src/payment/pocketsflow src/payment/pocketsflow
   npm install pocketsflow
   ```

2. `src/payment/paymentProcessor.ts`: add `"pocketsflow"` to
   `PaymentProcessorId` and pick the processor:

   ```ts
   import { pocketsflowPaymentProcessor } from "./pocketsflow/paymentProcessor";

   export type PaymentProcessorId = "stripe" | "lemonsqueezy" | "polar" | "paddle" | "pocketsflow";

   export const paymentProcessor: PaymentProcessor = pocketsflowPaymentProcessor;
   ```

3. `src/payment/paymentProcessorClient.ts`:

   ```ts
   import { pocketsflowPaymentProcessorClient } from "./pocketsflow/paymentProcessorClient";

   export const paymentProcessorClient: PaymentProcessorClient = pocketsflowPaymentProcessorClient;
   ```

4. `src/env.ts`: replace the Lemon Squeezy schema with ours:

   ```ts
   import { pocketsflowEnvSchema } from "./payment/pocketsflow/env";
   // in serverEnvValidationSchema:
   ...pocketsflowEnvSchema.shape,
   ```

5. `.env.server`:

   ```ini
   # Test mode key (Developers -> API keys with Test mode on). Never charges a real card.
   POCKETSFLOW_API_KEY=pk_test_...
   # Developers -> Webhooks: endpoint <your server>/payments-webhook, then copy its signing secret.
   POCKETSFLOW_WEBHOOK_SECRET=...
   # A subscription offer id per subscription plan, a product id for the credits plan.
   PAYMENTS_HOBBY_SUBSCRIPTION_PLAN_ID=...
   PAYMENTS_PRO_SUBSCRIPTION_PLAN_ID=...
   PAYMENTS_CREDITS_10_PLAN_ID=...
   ```

   Webhook events to select: `order.completed`, `invoice.payment_succeeded`,
   `customer.subscription.created`, `.updated`, `.deleted`, `.pause` and
   `.resumed`.

Connect a payout method once (**Payouts** in the dashboard) before the first
test checkout. Then buy a plan with the card `4242 4242 4242 4242`.

The full guide (local webhooks with ngrok, going live) is
[`pocketsflow.mdx`](./docs/pocketsflow.mdx), written for the Open SaaS docs.

## How it works

- **No customer object.** The checkout carries your user id as
  `clientReferenceId`; Pocketsflow sends it back on every webhook and lists a
  user's subscriptions by it. So `paymentProcessorUserId` is your user id.
- **State is fetched, not trusted from the payload.** Like the other Open SaaS
  processors, each subscription event re-reads the subscription
  (`subscribers.list({ clientReferenceId })`) and overwrites the copy on
  `User`, so late, duplicate or out-of-order webhooks are harmless.
- **Payments are recorded once.** `order.completed` (credits) and
  `invoice.payment_succeeded` (subscription charges) go through
  `processWebhookEventOnce`, keyed by the event id that retries share.
- **Manage subscription** opens the subscriber's Pocketsflow billing page
  (update card, cancel, resume).

## Moving your Lemon Squeezy subscribers

Your paying Lemon Squeezy subscribers can move too, without paying twice:
import them in the Pocketsflow dashboard (**Import -> Lemon Squeezy**), and
each one gets a link to carry their plan over, with nothing charged until
their old renewal date. Guide: https://www.pocketsflow.com/migrate/lemon-squeezy

## Status

Built against Open SaaS `main` (December 2026). `test/run.sh` clones Open
SaaS, selects Pocketsflow, type-checks it and runs a runtime test (21
checks: checkout, credits, subscription lifecycle, retried events, bad
signatures, moved Lemon Squeezy subscribers, revenue). A pull request to add
it upstream is in preparation; until then, copy it from here.
