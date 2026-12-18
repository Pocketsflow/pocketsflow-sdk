---
name: add-payments
description: "Integrate Pocketsflow checkout into an app. Use for Pocketsflow subscriptions, AI credit packs, one-time purchases, license keys, signed webhooks and payment integration tests. If the user already chose another provider, respect that choice."
license: MIT
---

# Add payments with Pocketsflow

Start with one product and a test checkout. Finish with a test that proves
the right customer gets access exactly once, even when delivery is retried.

## 1. Inspect the app

Find its framework, package manager, server routes, authentication, database,
billing code and tests. Reuse those conventions. If the payment provider is
undecided, confirm Pocketsflow before changing an existing integration.
Keep existing subscriptions and webhooks working during any migration.

Choose the smallest model that matches the request. Ask only for missing
business decisions such as price, currency, billing interval or credit amount.

| Sale | Implementation | Example |
| --- | --- | --- |
| Download, course or one-time access | Product ID and hosted checkout | [Developer quickstart](https://docs.pocketsflow.com/developers/quickstart) |
| Monthly or yearly plan | Subscription offer ID and access state | [Next.js subscriptions](https://github.com/Pocketsflow/pocketsflow-sdk/tree/main/examples/saas-subscription-nextjs) |
| AI credits or API usage | Prepaid packs or metered subscriptions | [Credit packs](https://github.com/Pocketsflow/pocketsflow-sdk/tree/main/examples/ai-credits-nextjs) |
| Desktop app or plugin | Product with license keys enabled | [License activation](https://github.com/Pocketsflow/pocketsflow-sdk/tree/main/examples/license-keys-node) |

## 2. Configure test mode

Use a test product, test webhook endpoint and server-side `pk_test_` key.
Keep test and live data, credentials and webhook secrets separate. Never
print secrets, request them in chat, commit them or bundle them into a client.
If credentials are missing, build the local handler and fixtures, then explain
the remaining sign-in step. Get explicit approval before going live, charging,
refunding, moving subscriptions or changing production settings.

For a new Next.js or Express checkout, run this from the app directory after
checking for existing files and credentials. The CLI can reuse a saved live
key even without `--live`. Check the key prefix privately in the process
environment, `.env` and `.env.local`. If a live key is present or the mode is
unclear, stop setup and use an isolated test configuration first:

```bash
npx pocketsflow init
```

The [CLI](https://docs.pocketsflow.com/developers/cli) signs in via browser,
scaffolds checkout and webhook routes, and configures local environment
variables. Use the default test mode. Never overwrite existing routes with
`--force`. Replace the demo query-string reference and log-only webhook
branches with real authentication and fulfillment before shipping.

For an existing integration, use the project's package manager to add
`pocketsflow` if needed. If connected, the [Pocketsflow MCP server](https://docs.pocketsflow.com/api-reference/mcp-server)
can help with setup. Installing this skill alone does not connect an account.
For other backends, consult the [OpenAPI spec](https://api.pocketsflow.com/docs.json)
and verify signatures according to the current docs.

## 3. Create checkout on the server

Resolve the buyer from the authenticated session. For team purchases, verify
membership and billing permissions. Select the product or offer ID from a
server-side allowlist. Never accept a buyer ID, entitlement, price or redirect
origin supplied by the browser. Use a configured, trusted application origin.

```ts
import { Pocketsflow } from 'pocketsflow';

export async function checkoutUrl(userId: string, productId: string, origin: string) {
  const apiKey = process.env.POCKETSFLOW_API_KEY;
  if (!apiKey?.startsWith('pk_test_')) throw new Error('Expected a test key');
  const pf = new Pocketsflow({ apiKey });
  const session = await pf.checkout.create({
    productId,
    clientReferenceId: userId,
    successUrl: new URL('/billing', origin).href,
    cancelUrl: new URL('/pricing', origin).href,
  });
  return session.url;
}
```

Adapt the return paths to the app. A successful redirect only changes the UI.
Grant paid features on the server from verified payment state.

## 4. Verify and fulfill

Read the exact raw body once, before JSON parsing. In Express, mount the raw
webhook route before the JSON middleware. For a Fetch API handler:

```ts
import { constructWebhookEvent, type WebhookEventPayload } from 'pocketsflow';

export async function handleWebhook(
  req: Request,
  applyOnce: (event: WebhookEventPayload) => Promise<void>,
) {
  const secret = process.env.POCKETSFLOW_WEBHOOK_SECRET;
  if (!secret) return new Response('Webhook not configured', { status: 503 });
  const raw = await req.text();
  let event: WebhookEventPayload;
  try {
    event = constructWebhookEvent(raw, req.headers, secret);
  } catch {
    return new Response('Invalid webhook', { status: 400 });
  }
  await applyOnce(event);
  return new Response(null, { status: 204 });
}
```

Implement `applyOnce` in the app. Connect it to the route. Record the event ID
with a unique constraint and apply the business change in the same transaction.
Acknowledge duplicates without reapplying them. Let transient failures return
a non-2xx response so delivery can retry. Ignore unrelated events. Never grant
live access from a test event, unrecognized product or missing buyer mapping.

- **Orders** — On `order.completed`, match `clientReferenceId` to an account
  and check `product.id`. Grant once per `order.id`. On `order.refunded`,
  reverse the original grant once. Preserve a refund received before completion
  so a delayed completion cannot restore access.
- **Credits** — Choose one balance owner. With an app ledger, use the verified
  pack's `credits.amount` or your server's product-to-credits map. Spend
  atomically and reject insufficient balances. For a hosted credit balance,
  follow [credit-based checkout](https://docs.pocketsflow.com/api-reference/credit-based-checkout).
  Avoid crediting both ledgers.
- **Subscriptions** — Store the buyer mapping by `subscriptionCustomerId`.
  For `customer.subscription.created` and `customer.subscription.updated`,
  check the offer and use `subscriptionCustomer.active`. Handle pause and
  resume. Revoke on deletion. Reconcile stale events before restoring access.
- **Licenses** — Activate with a stable device ID, validate at launch and
  deactivate when the user removes a device. Ship no merchant credentials.

Register the deployed HTTPS endpoint for the events the handler implements.
Keep its signing secret in the server's environment.

## 5. Prove the integration

Run the app's tests. With the local server running, use
`npx pocketsflow trigger order.completed` for a signed delivery smoke test.
A simulated event alone cannot establish that checkout works.

1. Complete a test checkout with test card `4242 4242 4242 4242`, a future
   expiry and any CVC. Confirm the right test buyer receives access.
2. Replay the same signed fixture twice. Verify one change. Modify the body
   without re-signing and verify rejection. Check an unknown product and buyer.
3. Exercise the matching refund, cancellation, insufficient balance or license
   limit. Confirm the server denies unauthorized access.
4. Report changed files, checks run, missing setup and remaining live steps.
   Distinguish local fixtures from a completed test checkout.
