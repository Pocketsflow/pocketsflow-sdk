# Pocketsflow Node.js SDK

Official Node.js/TypeScript SDK for the [Pocketsflow](https://pocketsflow.com) API.

## Start with the CLI

```bash
npx pocketsflow create my-app
```

<img src="https://cdn.pocketsflow.com/cli/create-1f8a17805f.gif" width="760" alt="A terminal where npx pocketsflow create asks what the app sells and the prices, then makes the app" />

A few questions (what you sell, the prices, monthly or yearly, a free trial)
and you have an app that takes payments: Next.js with sign-in
([Better Auth](https://www.better-auth.com)), a landing page, the app behind it,
a billing page and your products, already created in your account in test mode.
`npm run dev` starts it with test payments arriving live.

| Command | What it does |
| --- | --- |
| `npx pocketsflow` | Everything, in one menu |
| `create [folder]` | A new app with sign-in, a landing page and payments |
| `init` | Adds checkout and a webhook to the app you have |
| `flowy` | Ask Flowy about your business, or have it do the work. `topup` buys more tokens |
| `listen` | Real payment events, delivered to localhost. No tunnel |
| `trigger [event]` | A signed test event |
| `stats`, `orders`, `customers`, `balance` | How the business is doing |
| `products`, `link` | List, create and share what you sell |
| `login`, `logout`, `whoami` | Your account, in test or live mode |

Every command takes `--help`, and `--json` where there is something to read.
Refunds and withdrawals stay in the dashboard.
Guide: https://docs.pocketsflow.com/developers/cli

## Zero-config setup for coding agents

Run this in a Node app with a package.json, using Node 18 or newer.

```bash
npx pocketsflow setup
```

Open `pocketsflow/preview.html` to try the offline flow. Setup detects the
framework, package manager, TypeScript, common auth and database packages,
then writes pricing, checkout and webhook handlers. It tests a simulated
purchase locally with the SDK. No sign-in, API calls, environment file access,
dependency installation or project scripts. The first npx invocation may
download the CLI from npm.

For a reproducible agent run, inspect the plan first and use the same options
when applying it.

```bash
npx pocketsflow setup --credits 500 --price 9.99 --dry-run --json
npx pocketsflow setup --credits 500 --price 9.99 --json
```

Choose one offer per app. The default is a one-time purchase. Use
`--model subscription --name Pro --price 19` for a monthly example, or
`--credits 500` for a prepaid pack. Prices are illustrative USD amounts.
Hosted checkout always uses the server-selected product or subscription
offer. Confirm real prices, currency, interval and fulfillment with the owner.

| Stack | Generated integration |
| --- | --- |
| Next.js App Router | Node route handlers in app/ or src/app/, Clerk session adapter when @clerk/nextjs is present |
| Next.js Pages Router | API handlers with the body parser disabled, including src/pages/ |
| Express | Mount the generated pocketsflowRouter before express.json() |
| Other Node or frontend-only project | Standalone Node HTTP handler to mount on a server. Keep it out of the browser bundle. |
| PostgreSQL with pg | Reviewable schema and transactional event and grant store, with separate test and live scopes |

The stable paths are `GET /api/pocketsflow/pricing`,
`POST /api/pocketsflow/checkout` and `POST /api/pocketsflow/webhook`.
Check `pocketsflow/README.md` for project-specific steps. For example, Express
can use `app.use(pocketsflowRouter)` and Node can use
`http.createServer(pocketsflowRouter)`. The generated code is yours to edit.

### Agent contract

- `setup --json` returns one JSON object with schemaVersion 1, detected stack,
  offer, file actions, checks and remaining steps on success. Exit 0 means
  planned or scaffolded, 1 means invalid input or failure, 2 means blocked.
  Local results always report `hostedCheckoutTested: false`.
- Rerunning the same command keeps identical files. Edited files and conflicting
  routes block writes. Common competing payment dependencies require explicit
  `--alongside` after review. Dependency detection cannot discover every
  custom integration. Inspect existing billing before making changes.
- `init --agent` aliases setup. Bare `init` without a terminal also uses setup.
  For unattended use, prefer `setup` explicitly. The account wizard with
  `init --yes` can create published products.
- Setup runs only the bundled verification script. After approving the app
  dependency (`pocketsflow@^3.28.0`), repeat it with
  `node pocketsflow/verify.cjs`. It exercises the SDK with a stub checkout,
  throwaway signing secret, synthetic events and in-memory state. The HTML
  preview is illustrative. Test your own app adapters separately.

### From fixture to hosted test

1. Install the SDK in the application. Review the generated server module.
   Resolve the buyer from server authentication, including billing permissions
   for a team. Keep webhook access independent of interactive login.
2. Connect your durable store. In one transaction record the unique event ID,
   lock the order or membership key, and call `change.transition(current)`.
   A null result means no change. Persist a returned state and apply the
   corresponding change once. Validate buyer ownership and use an outbox for
   external side effects. Keep revocation records even for refunds that arrive
   first. Use one ledger for credits and separately record atomic spending.
   Reconcile ambiguous subscription updates against current server state.
3. A developer can run `npx pocketsflow connect --product <id>` in an
   interactive terminal to sign in and link an existing **test** product or
   offer. This saves a test key, local signing secret, product ID and trusted
   origin in the app's local configuration. It creates no products, subscriptions
   or remote endpoints. Existing billing settings are left alone.
4. Verify the origin and server configuration, apply the reviewed schema if
   using pg, and only then enable `ready` in the generated payments module.
   Routes return 503 until configured. Exercise a hosted test checkout and
   register a test endpoint with its own signing secret. Verify entitlement,
   retry and reversal in the app. A successful redirect grants nothing.
   Keep live credentials and data separate. [Test checkout guide](https://docs.pocketsflow.com/developers/quickstart)

## Interactive account wizard

For the existing account-first workflow, run this in a terminal.

```bash
npx pocketsflow init
```

It signs you in through the browser, creates your product, writes a checkout
route and a signed webhook route (Next.js App / Pages Router, Express),
saves the keys in `.env.local` (Next.js) or `.env` and attempts a test event. Then open
`http://localhost:3000/api/checkout` and pay with `4242 4242 4242 4242`.

```bash
npx pocketsflow trigger order.completed   # signed test event to your webhook route
npx pocketsflow webhook https://your-app.com   # when you deploy
```

Guide: https://docs.pocketsflow.com/developers/cli

## Add payments with your coding agent

[View the skill on Skills.sh](https://skills.sh/pocketsflow/pocketsflow-sdk/add-payments)
or [review the instructions](./skills/add-payments/SKILL.md). Install in your app:

```bash
npx skills add Pocketsflow/pocketsflow-sdk --skill add-payments
```

Choose your agent, then try this prompt in Codex, Claude Code or Cursor:

> Add Pocketsflow checkout for 500 credits at $9.99 in test mode. Use my
> existing authentication and database. Verify the signed webhook and
> prove that replaying the same order grants credits only once.

The standalone skill provides instructions. For account tools through MCP,
use the plugin below. The plugin already includes the same skill.

## Claude Code and Cursor plugin

Ask your coding agent to "add payments" and it wires Pocketsflow in for you
(checkout, subscriptions, credits or license keys, signed webhooks), with our
MCP server connected:

```text
/plugin marketplace add Pocketsflow/pocketsflow-sdk
/plugin install pocketsflow@pocketsflow
```

Cursor: install **Pocketsflow** from the plugin marketplace. Details:
[`plugins/pocketsflow`](./plugins/pocketsflow).

## Installation

```bash
npm install pocketsflow
# or
yarn add pocketsflow
# or
pnpm add pocketsflow
```

## Quick Start

```typescript
import { Pocketsflow } from 'pocketsflow';

const pocketsflow = new Pocketsflow({
  apiKey: 'pk_live_your_api_key_here',
});

// List all products
const products = await pocketsflow.products.list();

// Get a specific product
const product = await pocketsflow.products.get('product_id');

// Create a new product
const newProduct = await pocketsflow.products.create({
  name: 'My Digital Product',
  price: 29.99,
});
```

## Templates

For a new app, use `npx pocketsflow create`. To read one payment pattern on its
own, these small apps are in [`examples/`](./examples):

| Template | For |
| --- | --- |
| [`ai-credits-nextjs`](./examples/ai-credits-nextjs) | AI apps and APIs selling credit packs |
| [`saas-subscription-nextjs`](./examples/saas-subscription-nextjs) | SaaS with monthly and yearly plans |
| [`license-keys-node`](./examples/license-keys-node) | Desktop apps, CLIs and plugins |

```bash
npx degit Pocketsflow/pocketsflow-sdk/examples/ai-credits-nextjs my-app
```

## Configuration

```typescript
const pocketsflow = new Pocketsflow({
  apiKey: 'pk_live_your_api_key_here', // Required
  baseUrl: 'https://api.pocketsflow.com', // Optional, defaults to production
  timeout: 30000, // Optional, request timeout in ms
  maxRetries: 2, // Optional, safe retries (network errors, 502, 504)
});
```

### API key scopes

Each key has scopes: `read` (every GET), `write` (create, change, delete)
and `money` (refunds, disputes, subscription cancel / pause / resume /
upgrade / seats, charging saved cards, payouts). Pick them when you create
the key in Developers → API keys; keys made before scopes existed have all
three. A call outside the key's scopes throws an `InsufficientScopeError`
and nothing runs:

```typescript
import { InsufficientScopeError } from 'pocketsflow';

try {
  await pocketsflow.products.create({ name: 'Guide', price: 19 });
} catch (error) {
  if (error instanceof InsufficientScopeError) {
    error.requiredScope; // 'write'
    error.grantedScopes; // ['read']
  }
}
```

### Idempotency and retries

Every `POST` / `PATCH` carries an `Idempotency-Key`: the API runs it once
and answers a repeat with the same key (within 24 hours) with the first
response, so a retry can't create or refund twice. The SDK makes a fresh key
per call and retries network errors, `502` and `504` with that same key
(`maxRetries`, default 2; `0` turns it off).

To make a whole operation repeatable, for example a job that might run
twice, pin the key to something you can rebuild:

```typescript
const session = await pocketsflow
  .withIdempotencyKey(`checkout-${order.id}`)
  .checkout.create({ productId: 'prod_123' });
```

The same key with a different body throws a `PocketsflowError` with code
`IDEMPOTENCY_KEY_REUSED` (422).

### Test mode and live mode

The key prefix decides the mode, whatever the test-mode toggle in the
dashboard says:

- a `pk_test_...` key always reads and writes **test-mode** data;
- a `pk_live_...` key always reads and writes **live** data.

Lists return that mode's data, and anything you create (products, discounts,
webhooks, ...) lands in that mode. Webhook endpoints created with a test key
only receive test-mode events.

```typescript
const pocketsflow = new Pocketsflow({
  apiKey: 'pk_test_your_test_key_here',
});

const me = await pocketsflow.users.me();
me.testMode; // true for a pk_test_ key
```

Reads and updates by id act on your own items in either mode, so keep test and
live ids apart in your integration.

### Pagination

`orders.list()`, `payments.list()`, `subscribers.list()` and
`webhooks.deliveries.list()` are paginated: `page` (1-based, default `1`) and
`pageSize` (default `20`, **maximum `100`** — larger values are capped). They
resolve to `{ <items>, pagination: { totalCount, totalPages, currentPage,
pageSize, hasMore } }`; keep requesting `page + 1` while `hasMore` is `true`.
`partners.listReferrals()` / `.listReferralSales()` take `page` and `limit`
(maximum `100`) and resolve to `{ data, pagination: { currentPage, totalPages,
totalItems, hasNextPage, hasPrevPage, limit } }`. `licenses.list()` takes
`page` / `pageSize` (maximum `100`) and resolves to `{ data, pagination: {
page, pageSize, total, totalPages } }`. `team.activity()` pages with a cursor:
pass the returned `nextBefore` as `before`. Other list methods return the
full array.

## Resources

### Products

```typescript
// List all products
const products = await pocketsflow.products.list();

// Get a product
const product = await pocketsflow.products.get('product_id');

// Create a product (prices are in your account currency)
const product = await pocketsflow.products.create({
  name: 'Premium Course',
  description: 'Learn everything about...',
  price: 99.99,
  compareAtPrice: 149.99, // optional struck-through price
  productType: 'course', // 'file' | 'url' | 'course' | 'credits'
  thumbnail: imageUrl, // e.g. from images.upload()
});

// Update a product (only the fields you send change)
const updated = await pocketsflow.products.update('product_id', {
  name: 'Updated Name',
  price: 149.99,
  published: false,
});

// Delete a product
await pocketsflow.products.delete('product_id');

// Copy a catalog item (a one-time product or a subscription offer —
// whichever owns the id). `{ testMode: false }` copies a test-mode offer
// into live mode; the copy starts unpublished in live mode.
const copy = await pocketsflow.products.copy('product_id', { testMode: false });

// Abandoned checkout recovery: one email to a buyer who leaves the checkout.
// Turning it on needs the Growth plan (FeatureLockedError otherwise).
await pocketsflow.products.setAbandonedCheckout('product_id', true);

// Credit packs (AI apps): set a credits product's packs in one call. Every
// order.completed then carries `credits: { amount, variantId, source }`.
await pocketsflow.products.setCreditPacks('product_id', {
  packs: [
    { credits: 100, price: 5 },
    { credits: 500, price: 20 },
    { credits: 2000, price: 60 },
  ],
  delivery: 'webhook', // or 'license'
});
```

Products also carry `abandonedCheckoutEnabled` (read-only), `allowGifts`,
`availability` (`available` | `preorder` | `waitlist`) with `releaseAt`, and
`licenseKeys` (`{ enabled, activationLimit, validDays }`).

### Product Variants

```typescript
// Create a variant
const variant = await pocketsflow.variants.create({
  productId: 'product_id',
  name: 'Premium Version',
  price: 149.99,
});

// Delete a variant
await pocketsflow.variants.delete('variant_id');
```

### Orders

```typescript
// List orders with pagination and filters
const { orders, pagination } = await pocketsflow.orders.list({
  page: 1,
  pageSize: 20,
  startDate: '2024-01-01',
  endDate: '2024-12-31',
  productId: 'product_id', // optional filter
});

// Get one order: the sale with its fee breakdown, plus its product,
// customer, review and upsells
const { sale, product, customer, review } = await pocketsflow.orders.get('order_id');
sale.platformFee;
```

`orders` are one-time purchases. Subscription charges are in `payments`.

### Payments

The ledger of every sale: one-time purchases **and** subscription payments
(the initial charge plus every renewal).

```typescript
const { payments, pagination } = await pocketsflow.payments.list({
  type: 'subscription', // 'one_time' | 'subscription' | 'all' (default)
  page: 1,
  pageSize: 100, // maximum 100
  subscriptionId: 'offer_id', // optional filter (or productId)
});

// One payment with its product or subscription offer and customer.
// `{ live: true }` also fetches the live payment from the payments partner.
const detail = await pocketsflow.payments.get('payment_id', { live: true });
detail.payment.amount;
detail.paymentsPartner; // stored payments partner payload
```

### Customers

```typescript
// List all customers
const customers = await pocketsflow.customers.list({
  sortBy: 'createdAt', // 'email' | 'country' | 'numberOfOrders' | 'createdAt'
  sortOrder: 'desc',
});

// Only buyers of one product or subscription; each customer lists every
// product they bought in `products`
const buyers = await pocketsflow.customers.list({ productId: 'product_id' });
buyers[0].products; // [{ _id: 'product_id', name: 'My course' }, ...]

// Get a customer with their stats, orders, subscriptions and reviews
const { customer, stats, orders, subscriptions } = await pocketsflow.customers.get('customer_id');
```

### Email Subscribers & Product Audiences

```typescript
// One audience per product or subscription you sell
const audiences = await pocketsflow.newsletters.audiences.list();
// [{ productId, name, kind: 'product', subscribers: 120, customers: 140 }, ...]

// Add a product's buyers to your email list (omit productId for every buyer)
const result = await pocketsflow.newsletters.audiences.sync({ productId: 'product_id' });
// { customers: 140, added: 18, updated: 2, unsubscribed: 1 }

// Your email subscribers, optionally only one product audience
const subscribers = await pocketsflow.newsletters.subscribers.list({
  productId: 'product_id',
});
const subscriber = await pocketsflow.newsletters.subscribers.get('subscriber_id');

// Remove a contact from your list
await pocketsflow.newsletters.subscribers.delete('subscriber_id');
```

### Newsletter Posts & One-off Emails

```typescript
// Draft a post to one product audience, then send it now
const post = await pocketsflow.newsletters.posts.create({
  name: 'Launch announcement',
  subject: 'Version 2 is here',
  contentHtml: '<p>Hello!</p>',
  productIds: ['product_id'], // or sendToAll: true, subscriberIds, tags
});
await pocketsflow.newsletters.posts.send(post._id);

// Or schedule it
await pocketsflow.newsletters.posts.update(post._id, {
  status: 'scheduled',
  scheduledAt: '2026-11-01T09:00:00Z',
  scheduledTimezone: 'Europe/Paris',
});

const drafts = await pocketsflow.newsletters.posts.list({ status: 'draft' });
const one = await pocketsflow.newsletters.posts.get('post_id');
await pocketsflow.newsletters.posts.delete('post_id');

// Send a one-off email to 1 - 100 recipients (unsubscribed ones are skipped)
const sent = await pocketsflow.newsletters.send({
  to: ['buyer@example.com'],
  subject: 'Your access link',
  html: '<p>Here it is.</p>',
});
sent.status; // 'sent' | 'skipped'
sent.skipped; // addresses that were not emailed
```

### Reviews

```typescript
// List all reviews
const reviews = await pocketsflow.reviews.list();

// Reviews of one product
const productReviews = reviews.filter((r) => r.productId === 'product_id');
```

### Discounts

```typescript
// List all discounts
const discounts = await pocketsflow.discounts.list();

// Get a discount (`used`: sales that used it)
const discount = await pocketsflow.discounts.get('discount_id');

// Create a discount
const discount = await pocketsflow.discounts.create({
  name: 'Summer Sale',
  code: 'SUMMER20',
  value: 20,
  valueType: 'percentage', // or 'fixed'
  mainProductIds: ['product_id_1', 'product_id_2'],
  expiration: '2024-12-31',
  maxRedemptions: 100, // optional: 1 – 1,000,000 checkouts, null = unlimited
});

// Update a discount
const updated = await pocketsflow.discounts.update('discount_id', {
  value: 25,
  active: true,
});

// Delete a discount
await pocketsflow.discounts.delete('discount_id');

// Check a code the way the checkout does (public endpoints: no API key needed).
// Resolves to the discount, or throws a PocketsflowError: 404 (no such code
// for this product), 410 DISCOUNT_USED_UP (its maxRedemptions are used up) or
// 409 DISCOUNT_IN_USE (its last uses are held by other open checkouts).
const applied = await pocketsflow.discounts.apply('SUMMER20', 'product_id');

// Does any active discount apply to this product or subscription offer?
const hasDiscount = await pocketsflow.discounts.checkProduct('product_id'); // boolean
```

### Upsells

```typescript
// List all upsells
const { upsells } = await pocketsflow.upsells.list();

// Get an upsell
const upsell = await pocketsflow.upsells.get('upsell_id');

// Create an upsell
const upsell = await pocketsflow.upsells.create({
  name: 'Premium Upgrade',
  mainProductIds: ['product_id'],
  upsellProductId: 'premium_product_id',
  upsellPrice: 49.99,
  upsellDescription: 'Upgrade to premium!',
  primaryButtonText: 'Yes, upgrade me!',
  secondaryButtonText: 'No thanks',
});

// Update an upsell
const updated = await pocketsflow.upsells.update('upsell_id', {
  upsellPrice: 39.99,
  active: true,
});

// Delete an upsell
await pocketsflow.upsells.delete('upsell_id');
```

### Subscriptions

The `subscriptions` namespace manages buyer subscriptions. Subscription offers
(the recurring products you sell) use `subscriptionOffers`:

```typescript
// Create a subscription offer
const newOffer = await pocketsflow.subscriptionOffers.create({
  name: 'Pro Membership',
  price: 29,
  frequency: 'monthly',
  trialPeriod: 7,
});

// List and get subscription offers
const offers = await pocketsflow.subscriptionOffers.list();
const offer = await pocketsflow.subscriptionOffers.get(newOffer._id);

// Delete a subscription offer
await pocketsflow.subscriptionOffers.delete(newOffer._id);
```

```typescript
// A subscriber with its offer, customer and payment history
// (same data as subscribers.get(), under `subscriptionCustomer`)
const { subscriptionCustomer, payments } = await pocketsflow.subscriptions.get('subscriber_id');
```

`subscriptions.list()`, `subscriptions.cancel()` and `subscriptions.refund()`
are deprecated: list and manage memberships with `subscribers` below
(`subscriptions.cancel()` / `.refund()` call routes the API no longer serves).

### Subscribers

Buyers with a membership in one of your subscription offers:

```typescript
const { subscribers, pagination } = await pocketsflow.subscribers.list({
  status: 'active', // optional
  subscriptionId: 'offer_id', // optional
  pageSize: 50, // maximum 100
});

const s = subscribers[0];
s.membershipId; // mem_...
s.portalUrl; // hand this self-service link to the buyer as is
s.currentPeriodEnd; // next renewal (or end of access when cancelAtPeriodEnd)

// Your user's subscriptions, by the clientReferenceId you passed to checkout.create()
const mine = await pocketsflow.subscribers.list({ clientReferenceId: user.id });

// Link a subscriber that has none (moved from Lemon Squeezy, bought from your
// storefront) to your user. Later webhooks carry it.
await pocketsflow.subscribers.update('subscriber_id', { clientReferenceId: user.id });

// One subscriber, its offer, customer and every payment (initial + renewals).
// `{ live: true }` also fetches the live membership as `membership`.
const { subscriber, payments } = await pocketsflow.subscribers.get('subscriber_id');

// Manage the membership (subscriber _id or mem_... id)
await pocketsflow.subscribers.cancel('mem_123'); // at the end of the billing period
await pocketsflow.subscribers.pause('mem_123'); // stop charging, keep access
await pocketsflow.subscribers.resume('mem_123'); // resume, or undo a pending cancel

// Move a subscriber to another offer now, prorated, on their saved card
const quote = await pocketsflow.subscribers.upgradeQuote('mem_123', 'offer_id');
quote.chargeAmount; // newPrice - credit for the unused part of the period
const upgrade = await pocketsflow.subscribers.upgrade('mem_123', {
  subscriptionId: 'offer_id',
  idempotencyKey: 'upgrade-7f3c2a', // also sent as the Idempotency-Key header
});
upgrade.status; // 'succeeded', or 'processing' (subscription.upgraded / .upgrade_failed follows)
```

### Webhooks

```typescript
// List your endpoints (secrets are omitted)
const webhooks = await pocketsflow.webhooks.list();

// Get one, including its signing secret
const webhook = await pocketsflow.webhooks.get('webhook_id');

// Create an endpoint — store the returned secret.
// WEBHOOK_EVENTS (exported) lists every event type.
const { id, secret } = await pocketsflow.webhooks.create({
  url: 'https://your-server.com/webhook',
  events: ['order.completed', 'order.refunded'],
  description: 'My webhook',
});

// Update (PATCH): only the fields you send change
const updated = await pocketsflow.webhooks.update('webhook_id', {
  events: ['order.completed', 'order.refunded', 'customer.subscription.created'],
  active: false, // pause deliveries
});

// Rotate the signing secret (takes effect immediately)
const rotated = await pocketsflow.webhooks.rotateSecret('webhook_id');
rotated.secret;

// Send a sample event to this endpoint and see the outcome
const result = await pocketsflow.webhooks.test('webhook_id');
result.delivered; // whether your endpoint answered 2xx
result.deliveryId;

// Delete an endpoint
await pocketsflow.webhooks.delete('webhook_id');
```

Feature events have typed payloads: `order.post_purchase_accepted`
(`OrderPostPurchaseAcceptedEvent`), `funnel.lead` (`FunnelLeadEvent`),
`subscription.payment_failed` / `.recovered` / `.saved`, `usage.recorded`,
`usage.period_closed`, `installment.paid` / `.failed`, `split.created` /
`.paid`, `course.completed`, `certificate.issued`, `testimonial.submitted`,
`member.joined` / `.left`, `ab_test.completed`, `affiliate.tier_changed` and
`loyalty.credit_redeemed` (e.g. `MemberJoinedEvent`, `SplitPaidEvent`). In an
`ab_test.completed` body the test is `testId` / `testType`.

```typescript
import { constructWebhookEvent, FunnelLeadEvent } from 'pocketsflow';

const event = constructWebhookEvent(rawBody, headers, secret);
if (event.type === 'funnel.lead') {
  const { lead, funnel } = event as FunnelLeadEvent;
}
```

#### Delivery log

Every delivery attempt (including tests and redeliveries) is logged for 30 days:

```typescript
const { deliveredWebhooks, pagination } = await pocketsflow.webhooks.deliveries.list({
  webhookId: 'webhook_id', // optional
  event: 'order.completed', // optional
  pageSize: 100, // maximum 100
});

const delivery = await pocketsflow.webhooks.deliveries.get('delivery_id');
delivery.webhookData; // the exact body that was sent

// Replay a delivery your endpoint missed (same event id, freshly signed)
const redelivery = await pocketsflow.webhooks.deliveries.redeliver('delivery_id');
redelivery.delivered;
```

#### Verifying webhook signatures

Each delivery is a `POST` with a JSON body and these headers:

| Header | Value |
| --- | --- |
| `X-Pocketsflow-Event` | The event type, e.g. `order.completed` |
| `X-Pocketsflow-Event-Id` | The event id (`evt_...`), shared by retries — de-duplicate on it |
| `X-Pocketsflow-Signature-V2` | `t=<unix seconds>,v1=<hex HMAC-SHA256(secret, t + "." + rawBody)>` |
| `X-Pocketsflow-Signature` | Legacy: hex HMAC-SHA256(secret, rawBody) |

Verify `X-Pocketsflow-Signature-V2` against the **raw** request body, before
parsing JSON. `constructWebhookEvent` checks the signature in constant time,
rejects timestamps more than 300 seconds from now (replay protection), and
returns the parsed event:

```typescript
import express from 'express';
import { constructWebhookEvent, PocketsflowError } from 'pocketsflow';

const app = express();

app.post(
  '/webhooks/pocketsflow',
  express.raw({ type: 'application/json' }), // keep the raw bytes
  (req, res) => {
    let event;
    try {
      event = constructWebhookEvent(req.body, req.headers, process.env.POCKETSFLOW_WEBHOOK_SECRET!);
    } catch (err) {
      if (err instanceof PocketsflowError) return res.sendStatus(400);
      throw err;
    }

    // Retries share event.id (= X-Pocketsflow-Event-Id): handle each id once.
    switch (event.type) {
      case 'order.completed':
        // ...
        break;
    }
    res.sendStatus(200);
  }
);
```

Lower-level helpers:

```typescript
import {
  verifyWebhookSignature,
  verifyWebhookSignatureV1,
  generateWebhookSignatureHeader,
} from 'pocketsflow';

// V2: returns false for a missing, malformed, wrong or stale signature
verifyWebhookSignature(rawBody, req.headers['x-pocketsflow-signature-v2'], secret, {
  toleranceSeconds: 300, // default
});

// Legacy V1 (no timestamp, so no replay protection) still works
verifyWebhookSignatureV1(rawBody, req.headers['x-pocketsflow-signature'], secret);

// Build a valid V2 header to test your handler
const header = generateWebhookSignatureHeader(rawBody, secret);
```

### User / Account

```typescript
// Get current user info
const user = await pocketsflow.users.me();

// Update user settings
const updated = await pocketsflow.users.update({
  firstName: 'John',
  lastName: 'Doe',
  currency: 'USD',
});

// What the creator sells and where buyers pay ('pages': Pocketsflow pages,
// 'code': their own site or app). user.sellingSetup is null when they
// skipped the question: ask them before setting it.
await pocketsflow.users.updateSellingProfile({
  sellingPath: 'software',
  sellingSetup: 'code',
});

// Tracking pixels: they fire on your product page, checkout and order
// confirmation. A malformed ID is rejected with 400 (error.body.field names
// it); '' or null clears one. Adding or changing a pixel needs the Starter
// plan (FeatureLockedError otherwise).
await pocketsflow.users.updateTrackingPixels({
  facebookPixel: '123456789012345',
  googlePixel: 'G-ABC123XYZ9',
  googleTagManager: 'GTM-ABC1234',
  tiktokPixel: 'C4A1B2C3D4E5F6G7H8I9',
  redditPixel: 'a2_abc123def456',
  pinterestTag: null, // clear
});
```

Supported pixel fields: `facebookPixel`, `googlePixel`, `googleTagManager`,
`tiktokPixel`, `pinterestTag`, `snapchatPixel`, `twitterPixel`,
`twitterPurchaseEventId`, `linkedinPartnerId`, `linkedinConversionId`,
`redditPixel`, `microsoftUetTag`.

### Checkout Sessions

```typescript
// Create a checkout session
const session = await pocketsflow.checkout.create({
  productId: 'product_id', // the only required field
  variantId: 'variant_id', // optional: only for a product with variants
  // amount: 37.5, // instead of variantId: any amount ($37.50) on a pay-what-you-want product
  successUrl: 'https://your-site.com/success',
  cancelUrl: 'https://your-site.com/cancel',
  customerEmail: 'customer@example.com', // optional
  discountCode: 'SUMMER20', // optional
  metadata: { orderId: '12345' }, // optional
});

// Redirect customer to checkout
console.log(session.url); // https://...pocketsflow.com/checkout/...

// Live checkouts buyers left without paying, last 30 days (every plan)
const { count, amountUsd, windowDays } = await pocketsflow.checkout.abandonedSummary();
```

`productId` (a product or subscription offer) is the only required field.
Optional: `successUrl`, `cancelUrl`, `customerEmail` (+ `lockEmail: true` to
stop the buyer changing it), `discountCode`, and `clientReferenceId` /
`metadata`, which come back on the order and subscription webhook events.

### Refund Policies

`refunds` manages refund **policies**: the refund terms shown on your products'
checkout and product pages. To refund an order, see
[Refund an order](#refund-an-order).

```typescript
const policy = await pocketsflow.refunds.create({
  name: '14-day guarantee',
  policy: 'Full refund within 14 days, no questions asked.',
  period: 14,
  periodType: 'days', // or 'weeks'
});

const policies = await pocketsflow.refunds.list(); // each has `appliedTo`
const one = await pocketsflow.refunds.get(policy._id);
await pocketsflow.refunds.update(policy._id, { period: 30 });
await pocketsflow.refunds.delete(policy._id);
```

### Refund an order

An agent or a script can ask for a refund; the seller stays in control. At or
under their auto-approve limit (Developers → Refund requests, 0 by default) it
is refunded at once. Anything else waits for their approval: they get an
email, and it expires in 7 days. An API key can never approve.

```typescript
const result = await pocketsflow.orders.refund(orderId, {
  reason: 'Buyer asked within 14 days',
});
if (result.status === 'pending_approval') {
  // Later: 'refunded', 'declined', 'failed' or 'expired'.
  const request = await pocketsflow.refundRequests.get(result.refundRequest!.id);
}
const waiting = await pocketsflow.refundRequests.list({ status: 'pending' });
```

### Agent activity

Every write made with your API keys, by your code or an AI over MCP: the key
and app, the MCP tool, the object and each changed field before and after.
Kept 90 days; secrets are never stored.

```typescript
const { activity } = await pocketsflow.apiActivity.list({ source: 'mcp' });
for (const row of activity) {
  console.log(row.client, row.action, row.objectLabel, row.changes);
  // Claude products.update Notion planner [{ field: 'price', before: '19', after: '24' }]
}
```

### Images

Upload an image and use its hosted URL as a product `thumbnail`, in `images`,
or on your creator page. PNG, JPEG, WebP, GIF and AVIF are accepted. Needs
global `FormData` / `Blob` (Node 18+).

```typescript
import { readFile } from 'node:fs/promises';

const { imageUrl } = await pocketsflow.images.upload(await readFile('./cover.png'), {
  filename: 'cover.png',
  contentType: 'image/png',
});
// A Blob or File works too: pocketsflow.images.upload(file)
```

### Creator Page (Link in Bio)

One page per account:

```typescript
await pocketsflow.creatorPage.checkUsername('jane'); // throws 400 if taken
const page = await pocketsflow.creatorPage.create({
  username: 'jane',
  creatorName: 'Jane Doe',
  creatorBio: 'I make courses.',
  socialLinks: [{ name: 'instagram', url: 'https://instagram.com/jane' }],
  selectedProductIds: ['product_id'],
});

await pocketsflow.creatorPage.update({ template: 'template2' });
await pocketsflow.creatorPage.updateUsername('jane_doe');
const current = await pocketsflow.creatorPage.get();
await pocketsflow.creatorPage.delete();
```

### Partners (referral program)

```typescript
const partner = await pocketsflow.partners.create(); // needs a connected payout account
partner.referralCode;

const me = await pocketsflow.partners.get();
const stats = await pocketsflow.partners.stats(); // signups, sales, revenue, commission

// Paginated with page / limit (maximum 100)
const { data: referrals, pagination } = await pocketsflow.partners.listReferrals({ page: 1, limit: 50 });
const { data: sales } = await pocketsflow.partners.listReferralSales();

// Attribute your own (new) account to a partner's code
await pocketsflow.partners.registerReferral('REFCODE');
```

### Plans and entitlements

```typescript
// What your active plan unlocks (a lapsed paid plan reads 'free')
const ent = await pocketsflow.plans.entitlements(); // same as users.entitlements()
ent.plan; // 'free' | 'tier1' (Starter) | 'tier2' (Growth) | 'tier3' (Pro) | 'tier4' (Scale) | 'volume' | 'volume_max' | 'enterprise'
ent.feeRate; // 0.02, 0.01 on Volume, 0.005 on Volume Max
ent.seats; // team seats, null = unlimited
ent.can('upsells'); // true when features.upsells.allowed
ent.features.upsells; // { allowed, requiredPlan, requiredPlanName, reason, grandfatheredUntil }

// Every self-serve plan: prices (USD), fee rate, seats, limits and features
const plans = await pocketsflow.plans.list();
```

Orders carry `platformFeeRate` next to `platformFee`: the rate the fee was
charged at (`0.02`, `0.01` or `0.005`; null when no fee applied).

### Weekly report

The Monday growth email, free on every plan:

```typescript
const { subject, html, text, report } = await pocketsflow.weeklyReport.get();
report.current.revenue; // last week, account currency
report.revenueChangePct; // vs the week before (null when it had no revenue)
report.nextStep; // { id, title, body, cta, path, feature?, locked? }

const settings = await pocketsflow.weeklyReport.getSettings(); // { enabled, timeZone, nextSendAt }
await pocketsflow.weeklyReport.updateSettings({ enabled: false });
```

### Marketing

Posts, carousels and reels for your products, in your words or written by
Flowy. Start the 14-day free trial (or have a paid plan) and connect your
social accounts in the dashboard first. Until then you can only read and delete
posts: everything else answers `403 MARKETING_PLAN_REQUIRED`, and `offer` in
`marketing.get()` lists the plans.

```typescript
const { products, accounts, x, costs } = await pocketsflow.marketing.get();

// Your own words, exactly as written (no AI, no tokens), where you're connected
const connected = accounts.filter((a) => a.status === 'connected').map((a) => a.platform);
await pocketsflow.marketing.create({
  productId: products[0].id,
  text: "I spent 6 months on this course. It's out today.",
  channels: connected.filter((id) => ['x', 'threads', 'facebook', 'linkedin'].includes(id)),
  scheduledAt: '2027-01-04T09:00:00Z',
});

const { posts } = await pocketsflow.marketing.generate({
  productId: products[0].id,
  format: 'reel', // 'post' | 'carousel' | 'reel'
  channels: ['x'],
  count: 3,
  idea: 'The mistake most beginners make',
  language: 'en', // default: your account's language
});

// One of our photos behind the first slide's words (every plan, no tokens)
const [photo] = (await pocketsflow.marketing.photos()).filter((p) => p.topic === 'desk');
await pocketsflow.marketing.update(posts[0].id, {
  style: 'photo',
  slides: posts[0].slides.map((slide, i) =>
    i === 0 ? { ...slide, imageUrl: photo.url } : slide
  ),
});

// An AI picture for the first one (paid plans, bought tokens)
await pocketsflow.marketing.media.create(posts[0].id, { kind: 'image' });
const post = await pocketsflow.marketing.media.get(posts[0].id); // post.media.status

await pocketsflow.marketing.update(posts[0].id, { scheduledAt: '2027-01-04T18:00:00Z' });
```

A post can only be scheduled on connected accounts: when one isn't, the call
answers `409 MARKETING_CONNECT_FIRST`. A post you wrote then goes out by itself;
add your own photos or a video to it in the dashboard (`attachments`). One Flowy
wrote also needs its files (`filesReady`): open
[Marketing](https://app.pocketsflow.com/marketing) once after scheduling, and
they are made for every planned post. Otherwise you get a reminder.

### Tracked links

short links on your pages (`https://<you>.pocketsflow.com/go/<slug>`) that
count clicks, visitors and sales. Creating and editing need the Starter plan;
reads work on every plan but carry no stats (`statsLocked: true`) below it.

```typescript
const { available, suggestion } = await pocketsflow.trackedLinks.checkSlug('ig-bio');

const link = await pocketsflow.trackedLinks.create({
  destination: 'https://you.pocketsflow.com/p/course',
  slug: 'ig-bio', // optional, generated when omitted
  label: 'Instagram bio',
  channel: 'instagram', // instagram | tiktok | youtube | x | facebook | email | ads | other
  utm: { campaign: 'fall' }, // blanks are derived from the channel and slug
});
link.shortUrl;

// Stats over a range (defaults: from the link's creation to now)
const { links, totals, channels, daily } = await pocketsflow.trackedLinks.list({
  startDate: '2026-10-01T00:00:00Z',
  timezoneOffsetMinutes: new Date().getTimezoneOffset(),
  archived: true, // include archived links
});
const { stats, countries } = await pocketsflow.trackedLinks.get(link._id);

// Edit (the slug never changes) or archive (always allowed)
await pocketsflow.trackedLinks.update(link._id, { label: 'IG bio', archived: true });
```

### Pocketsflow badge

The "Powered by Pocketsflow" badge on your business, and the free months you
earn when businesses sign up through it:

```typescript
const badge = await pocketsflow.storeBadge.get(); // alias: pocketsflow.badge
badge.visible; // whether buyers see it now
badge.canHide; // Starter plan or higher

// Hiding it needs the Starter plan (FeatureLockedError otherwise)
await pocketsflow.storeBadge.update({ showPoweredBy: false });

const { code, link, clicks, signups, freeMonths } = await pocketsflow.storeBadge.referralStats();
```

### Team

Invite people to your business and group them into teams (Growth plan). An API
key acts as the business owner.

```typescript
const team = await pocketsflow.team.get(); // seats, members, invites, teams

const { invite, emailSent } = await pocketsflow.team.invites.create({
  email: 'sam@example.com',
  role: 'member', // 'owner' | 'admin' | 'member'
  teamIds: ['team_id'],
});
await pocketsflow.team.invites.resend(invite.id); // valid 7 more days
await pocketsflow.team.invites.cancel(invite.id);

await pocketsflow.team.members.update('member_id', { role: 'admin' });
await pocketsflow.team.members.update('member_id', { status: 'paused' });
await pocketsflow.team.members.remove('member_id');

const support = await pocketsflow.team.teams.create({ name: 'Support', areas: ['orders', 'emails'] });
await pocketsflow.team.teams.update(support.id, { areas: ['orders'] });
await pocketsflow.team.teams.delete(support.id);

// The activity log, newest first
let page = await pocketsflow.team.activity({ limit: 50 });
while (page.nextBefore) {
  page = await pocketsflow.team.activity({ before: page.nextBefore });
}
```

Inviting past your plan's seats throws a `SeatLimitError` (`limit`, `used`,
`pending`). Other team errors are `PocketsflowError`s with a `code` such as
`ROLE_FORBIDDEN`, `ALREADY_INVITED`, `ALREADY_MEMBER`, `LAST_OWNER` or
`RESEND_COOLDOWN`.

### Post-purchase offers and social proof

Growth checkout features, set per product. Turning either on needs the Growth
plan (`FeatureLockedError` otherwise); turning it off never does.

```typescript
// After purchase, offer another product at a discount (one click)
const offer = await pocketsflow.postPurchaseOffers.update('product_id', {
  enabled: true,
  productId: 'offered_product_id',
  discountPercent: 20, // 0 – 90
});
await pocketsflow.postPurchaseOffers.get('product_id');

// "9 people bought this this week", "Someone in Lyon bought this 2h ago", ratings
await pocketsflow.socialProof.updateSettings('product_id', {
  enabled: true,
  purchaseCount: true,
  countWindow: '7d', // or '24h'
  threshold: 3,
  recentPurchases: true,
  rating: true,
});
const settings = await pocketsflow.socialProof.getSettings('product_id');
const shown = await pocketsflow.socialProof.get('product_id'); // what the checkout shows (public)
```

A bad offer is a 400 whose `code` says why (`same_product`, `other_mode`,
`pay_what_you_want`, `credits`, `not_available`, `checkout_disabled`,
`too_cheap`). An accepted offer fires `order.post_purchase_accepted` (and
`order.completed` for the new order).

### Sales funnels

A free lead magnet, an email sequence and a paid offer (Growth plan for
`create` and `activate`):

```typescript
const templates = await pocketsflow.funnels.templates(); // welcome | minicourse | launch

const funnel = await pocketsflow.funnels.create({
  templateId: 'launch',
  leadMagnetProductId: 'free_product_id',
  offerProductId: 'paid_product_id',
  offerUrl: 'https://you.pocketsflow.com/p/course',
  discount: { code: 'LAUNCH20', value: 20 }, // optional, percentage by default
}); // status 'draft'

const detail = await pocketsflow.funnels.get(funnel._id); // emails + activation checklist
await pocketsflow.funnels.activate(funnel._id);
await pocketsflow.funnels.pause(funnel._id);
await pocketsflow.funnels.rename(funnel._id, 'Fall launch');

const funnels = await pocketsflow.funnels.list();
const { totals, stages, emails } = await pocketsflow.funnels.stats(funnel._id);
await pocketsflow.funnels.delete(funnel._id);
```

Each new lead fires the `funnel.lead` webhook event.

### License keys

Products with `licenseKeys.enabled` issue one key per sale. Set `validDays` to
sell a 30-day pass or a one-year license: each key stops working that many days
after the purchase.

```typescript
await pocketsflow.products.update('product_id', {
  licenseKeys: { enabled: true, activationLimit: 3, validDays: 365 }, // validDays: null = never expires
});

// Your keys (paginated: page / pageSize, maximum 100)
const { data: keys, pagination } = await pocketsflow.licenses.list({ productId: 'product_id' });
const key = await pocketsflow.licenses.get(keys[0].id);
await pocketsflow.licenses.disable(key.id);
await pocketsflow.licenses.enable(key.id);
await pocketsflow.licenses.resetActivations(key.id);

// A key with an end date: `expiresAt`, `expired`. Give it more time on renewal.
await pocketsflow.licenses.extend(key.id, { days: 30 });
await pocketsflow.licenses.extend(key.id); // adds the length it was sold with

// In your app (public endpoints: no API key is needed). They resolve with
// `valid: false` and a `code` for a bad key instead of throwing.
const check = await pocketsflow.licenses.activate({
  productId: 'product_id',
  licenseKey: '7KQ2M-X9D4R-T3VWB-8HNPC',
  instanceName: 'MacBook Pro', // omit instanceId to get a generated ins_… id
});
if (!check.valid) console.log(check.code); // e.g. 'license_expired', 'activation_limit_reached'
await pocketsflow.licenses.validate({ productId: 'product_id', licenseKey: '…', instanceId: check.instance?.id });
await pocketsflow.licenses.deactivate({ productId: 'product_id', licenseKey: '…', instanceId: check.instance!.id });

// Moving from another platform: import existing keys (up to 1,000 per call)
const { created, exists, errors, results } = await pocketsflow.licenses.import([
  { licenseKey: 'OLD-KEY-1234', productId: 'product_id', customerEmail: 'a@b.com', activationLimit: 3 },
]);
```

### Paid newsletter, segments, resends and subject tests

Membership offers that unlock paid posts (Growth plan):

```typescript
const nl = await pocketsflow.paidNewsletter.get(); // settings, offers and stats
await pocketsflow.paidNewsletter.update({ enabled: true, monthlyOfferId: 'offer_id' });
await pocketsflow.paidNewsletter.stats(); // paid / free subscribers, mrrCents
await pocketsflow.paidNewsletter.sync(); // re-tag the list from live memberships

// Who gets a post: 'everyone' | 'free' | 'paid'
await pocketsflow.newsletters.posts.setAudience('post_id', { audience: 'paid' });

// Resend to non-openers, and subject line tests (Growth plan)
await pocketsflow.newsletters.posts.resendToNonOpeners('post_id', { subject: 'In case you missed it' });
await pocketsflow.newsletters.posts.startSubjectTest('draft_id', { subjectB: 'Another subject' });
```

Audience segments (Growth plan) are saved rules over your list. Send a post
to one with `segmentId`:

```typescript
const segment = await pocketsflow.segments.create({
  name: 'Big spenders',
  definition: { groups: [{ rules: [{ type: 'spent', op: 'gt', amountCents: 10000 }] }] },
});
await pocketsflow.segments.count(segment._id);
const { data, nextCursor } = await pocketsflow.segments.listSubscribers(segment._id);
```

### Usage-based and per-seat pricing

Subscription offers with seats and meters (Pro plan):

```typescript
await pocketsflow.subscriptions.updateUsagePricing('offer_id', {
  meters: [{ key: 'api_calls', name: 'API calls', pricing: 'per_unit', unitAmountCents: 1, includedUnits: 1000 }],
});

// `idempotencyKey` is also sent as the Idempotency-Key header
const { replayed } = await pocketsflow.usage.report('mem_…', { meter: 'api_calls', quantity: 42, idempotencyKey: 'job-123' });
const usage = await pocketsflow.usage.get('mem_…'); // current period, records, past periods
await pocketsflow.subscriptions.updateSeats('mem_…', { quantity: 5 });
```

### Checkout offers and launch pricing

```typescript
// Payment plans, exit offers and downsells (Growth plan)
await pocketsflow.products.updatePaymentPlan('product_id', { enabled: true, installments: 3 });
await pocketsflow.products.updateExitOffer('product_id', { exitOffer: { enabled: true, value: 10 } });
await pocketsflow.checkoutOffers.get('product_id'); // public: what the checkout shows

// Flash sales, fair pricing and early-bird price steps (Growth plan)
await pocketsflow.flashSales.create({
  name: 'Black Friday',
  startsAt: '2026-11-27T00:00:00Z',
  endsAt: '2026-11-30T23:59:59Z',
  value: 30, // percent off (valueType 'fixed' for an amount)
});
await pocketsflow.fairPricing.update({ enabled: true });
await pocketsflow.products.setPriceSteps('product_id', { enabled: true, steps: [{ price: 19, maxSales: 50 }, { price: 29 }] });

// Public: the price a buyer pays now
const quote = await pocketsflow.pricing.quote('product_id', { tz: 'Asia/Kolkata', orderBumpIds: ['bump_id'] });
```

Bundles (Growth plan) and "Buy more, save more" (every plan):

```typescript
await pocketsflow.bundles.update('product_id', { productIds: ['a', 'b', 'c'] });
await pocketsflow.tieredDiscounts.update({ enabled: true, tiers: [{ minItems: 2, percentOff: 10 }] });
```

Orders priced this way carry `pricing`, `installment`, `bundleItems` and
`tieredDiscount`.

### Delivery: limited drops, PDF stamping, download limits

```typescript
await pocketsflow.products.updateLimitedDrop('product_id', { enabled: true, quantity: 100 }); // Starter
await pocketsflow.products.getDropAvailability('product_id'); // public: copies left
await pocketsflow.products.updatePdfStamping('product_id', { enabled: true }); // Starter
await pocketsflow.products.updateDownloadLimits('product_id', { enabled: true, maxDownloads: 5 }); // Growth

const downloads = await pocketsflow.orders.getDownloads('order_id');
await pocketsflow.orders.resetDownloads('order_id');
```

### Courses and certificates

Drip rules, quizzes and certificates (Growth plan to change them):

```typescript
await pocketsflow.courses.update('product_id', {
  lessons: [{ lessonId: 'les_…', drip: { type: 'afterDays', days: 7 } }],
  certificate: { enabled: true },
});
await pocketsflow.courses.upsertQuiz('product_id', 'les_…', { passMark: 80, questions: [/* … */] });
await pocketsflow.courses.stats('product_id');
await pocketsflow.certificates.verify('7K2QX9MD4HTR'); // public
```

### Analytics

```typescript
const range = { from: '2026-09-01', to: '2026-09-30', timezoneOffsetMinutes: new Date().getTimezoneOffset() };
await pocketsflow.analytics.preview(range); // every plan
await pocketsflow.analytics.summary(range); // Growth: KPIs vs the previous period
await pocketsflow.analytics.funnel(range);
await pocketsflow.analytics.revenueBySource({ ...range, dimension: 'utm_campaign' });
await pocketsflow.analytics.cohorts({ months: 6 });
await pocketsflow.analytics.netRevenue({ ...range, groupBy: 'country' });
await pocketsflow.analytics.mrr({ subscriptionId: 'offer_id' }); // Pro
```

### Unique coupons and personal deadlines

```typescript
// One-time codes on a discount with `uniquePerRecipient: true` (every plan)
await pocketsflow.discounts.createUniqueCodes('discount_id', { emails: ['a@b.com'] });
const { codes, stats, nextCursor } = await pocketsflow.discounts.listUniqueCodes('discount_id');
const csv = await pocketsflow.discounts.exportUniqueCodes('discount_id'); // CSV text
await pocketsflow.discounts.apply('VIP-7KQ2MX9D', 'product_id', { email: 'a@b.com' });

// A countdown offer per contact (Pro plan)
const deadline = await pocketsflow.personalDeadlines.create({
  name: '72-hour offer',
  productId: 'product_id',
  offer: { type: 'percentage', value: 30 },
});
const { url } = await pocketsflow.personalDeadlines.start(deadline._id, { email: 'a@b.com' });
```

### Subscription retention

Failed payment recovery, cancellation save offers and intro pricing (Pro
plan to turn them on):

```typescript
await pocketsflow.retention.recoverySummary({ days: 30 });
await pocketsflow.retention.listAtRisk({ status: 'open' });
await pocketsflow.retention.updateRecoverySettings({ enabled: true, finalAction: 'pause' });
await pocketsflow.retention.updateOffer('offer_id', {
  saveOffers: { enabled: true, discountPercent: 30, discountMonths: 3 },
  intro: { enabled: true, price: 1, periods: 1 },
});
```

A bad value is a 400 with `code: "INVALID_RETENTION_CONFIG"` and the field in
`error.body.field`.

### Revenue splits

Share a product's sales with co-creators (Growth plan to invite; money in
`…Cents` fields is integer cents):

```typescript
await pocketsflow.revenueSplits.create({ productId: 'product_id', email: 'co@creator.com', sharePercent: 30 });
await pocketsflow.revenueSplits.product('product_id'); // shares and free slots
const { sales, nextCursor } = await pocketsflow.revenueSplits.sales({ limit: 20 });

// As the co-creator
const invites = await pocketsflow.revenueSplits.invites();
await pocketsflow.revenueSplits.accept(invites[0].id);
await pocketsflow.revenueSplits.earnings();
```

### Signup forms, testimonials and the attribution survey

```typescript
// Embeddable signup forms (Growth plan): the result carries `embed.script`
const form = await pocketsflow.signupForms.create({ name: 'Footer', type: 'popup' });
await pocketsflow.signupForms.update(form._id, { status: 'paused' });
await pocketsflow.signupForms.subscribe(form._id, { email: 'a@b.com' }); // public

// Testimonials (Growth plan)
const { testimonials } = await pocketsflow.testimonials.list({ status: 'pending' });
await pocketsflow.testimonials.moderate(testimonials[0].id, { featured: true });
await pocketsflow.testimonials.wall('product_id'); // public

// "How did you hear about us?" (Growth plan)
await pocketsflow.attributionSurvey.update({ enabled: true });
await pocketsflow.attributionSurvey.report({ startDate: '2026-09-01', endDate: '2026-09-30' });
```

### Customer CRM and benchmarks

Pro plan:

```typescript
const { data, nextCursor } = await pocketsflow.customers.listProfiles({ sort: 'ltv', tag: 'vip' });
const profile = await pocketsflow.customers.getProfile('customer_id'); // LTV, timeline, notes
await pocketsflow.customers.addNote('customer_id', { body: 'Asked about a team plan' });
await pocketsflow.customers.setTags('customer_id', { tags: ['vip'] });

const { metrics, cohort } = await pocketsflow.benchmarks.get();
```

### Memberships

Subscription offers that unlock products, members-only posts and a
community (Pro plan to create or edit):

```typescript
const membership = await pocketsflow.memberships.create({ name: 'Inner circle', offerIds: ['offer_id'] });
await pocketsflow.memberships.listMembers(membership._id, { status: 'active' });
await pocketsflow.memberships.posts.create(membership._id, { title: 'Welcome', html: '<p>Hi</p>', status: 'published', notify: true });
const { threads } = await pocketsflow.memberships.threads.list(membership._id);
await pocketsflow.memberships.threads.moderate(membership._id, threads[0]._id, { pinned: true });
await pocketsflow.memberships.replies.moderate(membership._id, 'reply_id', { hidden: true });
await pocketsflow.memberships.banMember({ email: 'troll@example.com', hideContent: true });
```

### Creator services and Google Sheets sync

```typescript
const services = await pocketsflow.creatorServices.get();
await pocketsflow.creatorServices.createDisputeHelp({ saleId: 'order_id', message: 'The buyer says…' }); // every plan (priority on Pro)
await pocketsflow.creatorServices.getAccountManager(); // Volume
await pocketsflow.creatorServices.listDisputeCovers(); // Volume

// Google Sheets (Pro plan)
const { url } = await pocketsflow.sheetsSync.connect(); // open the consent page
await pocketsflow.sheetsSync.setSpreadsheet({ mode: 'create', backfillDays: 30 });
await pocketsflow.sheetsSync.syncNow();
```

### Referrals, recommendations and agencies

Free on every plan:

```typescript
const { link, freeMonths } = await pocketsflow.referrals.stats();
await pocketsflow.referrals.list();

await pocketsflow.recommendations.search('ana');
await pocketsflow.recommendations.update({ showRecommendations: true, picks: [{ username: 'ana' }] });

// Agency side
await pocketsflow.agency.create({ name: 'Studio' });
await pocketsflow.agency.clients();
await pocketsflow.agency.statement('2026-09');

// Client side: let an agency manage your business
await pocketsflow.agencyAccess.preview('AGENCY_CODE');
await pocketsflow.agencyAccess.invite('AGENCY_CODE');
```

### A/B tests

Price, headline, cover or checkout layout tests (Pro plan):

```typescript
const abTest = await pocketsflow.abTests.create({
  productId: 'product_id',
  type: 'price',
  variants: [{ label: 'Higher', price: 49 }],
});
const results = await pocketsflow.abTests.results(abTest._id);
await pocketsflow.abTests.declareWinner(abTest._id, { variantId: results.recommendation.variantId! });

// Public: a visitor's variant (no API key needed)
await pocketsflow.abTests.assign({ productId: 'product_id', visitorId: 'visitor_id' });
```

### Loyalty and affiliate tiers

```typescript
// Points and store credit (Growth plan)
await pocketsflow.loyalty.updateSettings({ enabled: true, earnPointsPerUnit: 10, pointsPerCreditUnit: 100 });
await pocketsflow.loyalty.getSummary(); // outstanding liability
await pocketsflow.loyalty.adjustPoints({ email: 'a@b.com', points: 500, idempotencyKey: 'gift-1' });

// Tiered commissions and milestone bonuses (Pro plan)
await pocketsflow.affiliateTiers.update({
  enabled: true,
  period: 'month',
  tiers: [{ minSales: 0, rate: 20 }, { minSales: 10, rate: 30 }],
});
await pocketsflow.affiliateTiers.listProgress();
```

### Migrations

Import products, customers, orders, subscribers and license keys from another
platform (every plan, including Free):

```typescript
const job = await pocketsflow.migrations.create({ source: 'gumroad' });
await pocketsflow.migrations.addFile(job._id, { kind: 'products', csv: productsCsv });
const dryRun = await pocketsflow.migrations.dryRun(job._id);
if (dryRun.canStart) await pocketsflow.migrations.start(job._id);
await pocketsflow.migrations.get(job._id); // poll progress
const report = await pocketsflow.migrations.report(job._id);
const problems = await pocketsflow.migrations.errorsCsv(job._id); // CSV text

// Review and publish the products it created
const review = await pocketsflow.migrations.publishReview(job._id);
const ready = review.rows.filter((r) => r.state === 'ready').map((r) => r.productId);
const { results, counts } = await pocketsflow.migrations.publish(job._id, ready); // 1 – 200 ids
```

### Credits

Prepaid balances on `credits` products, one per buyer per product:

```typescript
const accounts = await pocketsflow.credits.listAccounts({ productId: 'product_id', status: 'active' });
const account = await pocketsflow.credits.getAccount(accounts[0].id);

// Record usage; emptying the balance runs one auto-refill if the buyer opted in
const { account: after, refill } = await pocketsflow.credits.deduct({
  accountId: account.id,
  amountCents: 250,
  reason: 'Image generation',
});

// Charge the buyer's saved card for a top-up (needs their consent to saved-card charges)
const { charge } = await pocketsflow.credits.topUp(account.id, {
  amountCents: 2000, // $0.50 – $10,000
  idempotencyKey: 'topup-42', // also sent as the Idempotency-Key header
});
charge.status; // 'succeeded', or 'processing' (credit.top_up.succeeded / .failed follows)
```

### Search

One query across orders, customers, products (and subscription offers),
subscribers and discounts, the same search as ⌘K in the dashboard. Available
on every plan; 120 searches per minute per account.

```typescript
const results = await pocketsflow.search.query('ana');
const orders = await pocketsflow.search.query('ana', { types: ['orders', 'customers'], limit: 10 });

for (const group of results.groups) {
  for (const hit of group.hits) {
    hit.title; // 'Ana Lopez'
    hit.meta.amount; // 49.99 (major units of hit.meta.currency)
    hit.match; // 'id' | 'email' | 'name' | 'amount' | 'code' | 'slug' | 'product'
    `https://app.pocketsflow.com${hit.path}`; // opens the record in the dashboard
  }
  group.hasMore; // more records match: page with the list methods
}
```

`types` is any of `orders`, `customers`, `products`, `subscriptions`,
`discounts` (default: all). `limit` is hits per type, 1 to 20 (default 5). A
`pk_test_` key searches test data (`results.testMode` says which). A missing
`q` or an unknown type throws a `PocketsflowError` with `status` 400, and
going over the rate limit one with `status` 429 and `code: 'RATE_LIMITED'`.

### Penny

Pocketsflow Penny 1 is a small open decision model: ask one typed question
about a situation and get the answer with a calibrated confidence. 1,000 free
decisions per account per calendar month (UTC), then prepaid credits. API keys
only.

```typescript
const decision = await pocketsflow.penny.decide({
  state: { order_id: 'ord_123', amount: 49.99, reason: 'Never received the file' },
  question: 'What should we do with this refund request?',
  type: 'choice',
  options: ['Refund in full', 'Offer store credit', 'Decline politely'],
});

decision.choice; // 'Refund in full'
decision.confidence; // 0.8398
decision.auto; // true: confident enough to act without a person

const usage = await pocketsflow.penny.usage();
usage.free_remaining; // 958
usage.buy_url; // checkout link for more credits, or null
```

`type` is `choice` (pick one of 2-8 `options`), `yes_no` (`decision.yes`) or
`score` (1-5, `decision.score`; say in the question what 1 and 5 mean). `state`
is a string or any JSON object. Once the free decisions and credits are used
up, `decide` throws a `PocketsflowError` with `status` 402 and
`body.error === 'penny_credits_exhausted'`; `body.buy_url` links to more
credits.

### Enterprise

Pocketsflow Enterprise runs a white-label workspace of sellers
(sub-accounts). Its API takes an **enterprise API key** (`ek_live_...`),
created by an owner in the Enterprise Admin (Settings > API keys); a creator
`pk_` key gets `401`. Every call only sees your own workspace.

```typescript
const pf = new Pocketsflow({ apiKey: 'ek_live_your_enterprise_key' });

// Sellers, newest first: search by email, name or subdomain
const { items, total } = await pf.enterprise.subaccounts.list({ search: 'maya', filter: 'selling' });
const seller = await pf.enterprise.subaccounts.get(items[0].userId); // profile, stats, payouts, recent activity
await pf.enterprise.subaccounts.listProducts(seller.profile.userId, { pageSize: 50 });
await pf.enterprise.subaccounts.getBalance(seller.profile.userId); // { balances } or { error }

// Pause selling or hold payouts (the reason goes to your audit log)
await pf.enterprise.subaccounts.pause(seller.profile.userId, { reason: 'Chargeback review' });
await pf.enterprise.subaccounts.unpause(seller.profile.userId);
await pf.enterprise.subaccounts.holdPayouts(seller.profile.userId);
await pf.enterprise.subaccounts.releasePayouts(seller.profile.userId);

// Sales across every seller, with the platform fee split
await pf.enterprise.transactions.list({ status: 'paid', from: '2026-11-01', to: '2026-11-30' });

// Withdrawal approvals
const pending = await pf.enterprise.withdrawals.list({ status: 'pending' });
await pf.enterprise.withdrawals.approve(pending.items[0].id); // 'paid', or 'failed' with a reason
await pf.enterprise.withdrawals.reject(pending.items[1].id, { reason: 'Duplicate request' });

// Your earnings: totals, lines (negative on refunds) and settlements
const earnings = await pf.enterprise.earnings.list({ from: '2026-11-01', to: '2026-11-30' });
earnings.totals.unsettledUsd;
```

Lists take `page` (1-based) and `pageSize` (default `25`, maximum `100`) and
resolve to `{ items, page, pageSize, total }`; `from` / `to` are days
(`YYYY-MM-DD`, UTC, inclusive). Money moved is a decimal string (`amount`,
`available`) with a `usd` number for display. Errors are `PocketsflowError`s
with the API's `code`: `not_found` (`404`, not in your workspace),
`platform_hold` (`409`, `unpause` can't lift a hold by the platform),
`not_pending`, `payouts_held` (`409` on a withdrawal),
`partner_unavailable` (`503`: approve again, it never pays twice) and
`tenant_suspended` (`403`).

## Error Handling

```typescript
import { Pocketsflow, PocketsflowError } from 'pocketsflow';

try {
  const product = await pocketsflow.products.get('invalid_id');
} catch (error) {
  if (error instanceof PocketsflowError) {
    console.error('API Error:', error.message);
    console.error('Status:', error.status); // HTTP status code
    console.error('Code:', error.code); // Error code if available
    console.error('Body:', error.body); // the parsed error body, if any
  }
}
```

### Plan-gated features

A call that needs a higher plan throws a `FeatureLockedError` (a 403 with
`code: "FEATURE_LOCKED"`). It extends `PocketsflowError`, so existing checks
keep working:

```typescript
import { FeatureLockedError } from 'pocketsflow';

try {
  await pocketsflow.upsells.create({ mainProductIds: ['product_id'], upsellProductId: 'other_id', upsellPrice: 9 });
} catch (error) {
  if (error instanceof FeatureLockedError) {
    error.feature; // 'upsells'
    error.currentPlan; // 'free'
    error.requiredPlan; // 'tier2'
    error.requiredPlanName; // 'Growth'
    error.requiredPlanPrice; // 49 (USD / month)
    error.upgradeUrl; // https://app.pocketsflow.com/profile/billing
  }
}
```

Methods that can throw it: `upsells.create` / `.update`,
`creatorPage.create` / `.update` (premium templates),
`products.setAbandonedCheckout(id, true)`, `users.updateTrackingPixels`,
`storeBadge.update({ showPoweredBy: false })`, `trackedLinks.create` /
`.update`, `team.invites.create`, `team.teams.create` / `.update`,
`postPurchaseOffers.update`, `socialProof.updateSettings`,
`funnels.create` / `.activate`, and the writes that turn on a plan feature
in `paidNewsletter`, `segments`, `usage`, `subscriptions.updateSeats` /
`.updateUsagePricing`, `products` (payment plan, exit offer, price steps,
fair pricing, limited drop, PDF stamping, download limits), `flashSales`,
`fairPricing`, `courses`, `analytics` (every report but `preview`),
`personalDeadlines`, `retention`, `bundles`, `revenueSplits.create` /
`.resend`, `signupForms`, `testimonials`, `attributionSurvey`, `customers`
(CRM methods), `benchmarks`, `memberships`, `creatorServices`, `sheetsSync`,
`abTests.create`, `loyalty` and `affiliateTiers`. Check ahead with
`(await pocketsflow.plans.entitlements()).can('upsells')`.

## TypeScript

The SDK is written in TypeScript and includes full type definitions:

```typescript
import {
  Pocketsflow,
  Product,
  Order,
  Customer,
  CreateProductParams,
} from 'pocketsflow';

const params: CreateProductParams = {
  name: 'My Product',
  price: 29.99,
};

const product: Product = await pocketsflow.products.create(params);
```

## Requirements

- Node.js 16.0.0 or later
- A Pocketsflow account with API keys

## API Documentation

For full API documentation, visit [https://api.pocketsflow.com/docs](https://api.pocketsflow.com/docs)

## Support

- Documentation: [https://docs.pocketsflow.com](https://docs.pocketsflow.com)
- API Reference: [https://api.pocketsflow.com/docs](https://api.pocketsflow.com/docs)
- Support: [https://pocketsflow.com/support](https://pocketsflow.com/support)

## License

MIT
