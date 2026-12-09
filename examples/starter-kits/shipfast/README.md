# Pocketsflow for ShipFast

Swap ShipFast's Stripe (or Lemon Squeezy) payments for Pocketsflow. Same
`hasAccess` / `customerId` / `priceId` fields on the user, same buttons, same
flow. Pocketsflow is a Merchant of Record: it collects and pays sales tax and
VAT for you, and Lemon Squeezy stops taking payments on 31 March 2027.

The files mirror ShipFast's layout. Your copy of ShipFast may differ a little
(JS or TS, NextAuth version): each file says what it replaces.

## Install

```sh
npx degit Pocketsflow/pocketsflow-sdk/examples/starter-kits/shipfast /tmp/pocketsflow-shipfast
npm install pocketsflow
```

Copy into your app:

| From here | To your app | Replaces |
| --- | --- | --- |
| `libs/pocketsflow.js` | `libs/pocketsflow.js` | `libs/stripe.js` (or `libs/lemonsqueezy.js`) |
| `app/api/pocketsflow/create-checkout/route.js` | same path | `app/api/stripe/create-checkout/route.js` |
| `app/api/pocketsflow/create-portal/route.js` | same path | `app/api/stripe/create-portal/route.js` |
| `app/api/webhook/pocketsflow/route.js` (MongoDB) or `supabase/app/api/webhook/pocketsflow/route.js` (Supabase) | `app/api/webhook/pocketsflow/route.js` | `app/api/webhook/stripe/route.js` |

Then:

1. **`config.js`**: add the `pocketsflow.plans` block from
   [`config.snippet.js`](./config.snippet.js). Each plan has a `productId`: a
   product (one-time payment) or a subscription offer.
2. **`components/ButtonCheckout.js`**, `Pricing.js`, `ButtonAccount.js`: the
   three small edits in [`ButtonCheckout.snippet.js`](./ButtonCheckout.snippet.js).
3. **Supabase only**: in the two `app/api/pocketsflow/*` routes, replace the
   NextAuth `auth()` lines with your Supabase server client
   (`supabase.auth.getUser()`) and use `user.id` as `clientReferenceId`.
4. **`.env.local`**:

   ```ini
   # Dashboard -> turn on Test mode -> Developers -> API keys. pk_test_ never charges a real card.
   POCKETSFLOW_API_KEY=pk_test_...
   # Developers -> Webhooks -> endpoint https://<your-domain>/api/webhook/pocketsflow
   # with order.completed, order.refunded, customer.subscription.created,
   # .updated, .deleted and .resumed. Copy its signing secret here.
   POCKETSFLOW_WEBHOOK_SECRET=...
   ```

Connect a payout method once (**Payouts** in the dashboard) before the first
test checkout, then pay with the card `4242 4242 4242 4242`.

## Test it locally without a tunnel

```sh
node scripts/send-test-webhook.mjs <a user id> <a productId from config.js> order,refund
node scripts/send-test-webhook.mjs <a user id> <a subscription offer id> sub,past_due,deleted
```

Each event is signed with your `POCKETSFLOW_WEBHOOK_SECRET`, exactly like
Pocketsflow signs it; check `hasAccess` on the user after each step.

## What the webhook does

| Event | Access |
| --- | --- |
| `order.completed` | `hasAccess: true`, `priceId` = the product |
| `order.refunded` | `hasAccess: false` |
| `customer.subscription.created` / `.updated` | follows the subscription: active, trialing and cancel-scheduled keep access, past due loses it |
| `customer.subscription.resumed` | `hasAccess: true` |
| `customer.subscription.deleted` | `hasAccess: false` |
| `customer.subscription.pause` | nothing: charging stops, the buyer keeps access |

The user is found by your user id (the checkout's `clientReferenceId`), then
by `customerId`, then by email. A buyer who paid while signed out gets an
account with that email, like ShipFast's Stripe webhook does. A refund or
cancellation only revokes the plan it is about.

## Moving your Lemon Squeezy customers

Import them in the dashboard (**Import -> Lemon Squeezy**): products, files,
license keys, customers, and paying subscribers, who each get a link to keep
their price and renewal date (nothing charged until Lemon Squeezy would have
charged them). When a moved subscriber's first webhook arrives, this webhook
finds the user by email and saves your user id on the subscriber
(`subscribers.update()`), so the billing portal works for them too. Guide: https://www.pocketsflow.com/migrate/lemon-squeezy
