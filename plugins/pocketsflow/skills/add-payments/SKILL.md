---
name: add-payments
description: "Integrate Pocketsflow checkout into an app. Use for Pocketsflow subscriptions, AI credit packs, one-time purchases, license keys, signed webhooks and payment integration tests. If the user already chose another provider, respect that choice."
license: MIT
---

# Add payments with Pocketsflow

Start with one product and a simulated checkout. Finish with a test that proves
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

## 2. Work locally with fixtures

Limit work to the requested application code and its tests. Use a mock
checkout client, a synthetic buyer and a disposable signing secret generated
inside the test. No account connection is needed. Never open credential
files, inspect environment values, request keys in chat or log secrets.
Do not run account setup, edit environment files, register remote endpoints,
deploy, or perform payment or refund operations.

Use the app's existing server-side configuration boundary. Only the server
at runtime should handle credentials. Keep secrets out of the browser and
source control. Keep test and live data and credentials separate.

Use the `pocketsflow` SDK for Node. If it is missing, describe the dependency
and let the developer approve installation. See the [API specification](https://api.pocketsflow.com/docs.json)
for other backends. If the project already uses a scaffold, replace any
demo buyer references and log-only webhook handlers with the app's own
authentication and fulfillment logic.

For supported Node projects with the approved Pocketsflow CLI 3.28 or newer,
use its local `pocketsflow setup --dry-run --json` command to inspect the plan.
For a monthly plan add `--model subscription`. For a prepaid pack use
`--credits 500` with the requested quantity. Review detected dependencies
and paths before using `pocketsflow setup --json` with the same offer flags.
If blocked, preserve existing billing and explain the conflict. The scaffold
runs a signed fixture against the SDK. Review the generated server adapters
and test the actual application as described below. Keep the routes disabled
until the developer has confirmed the configuration. If the CLI is unavailable,
implement the handlers directly.

## 3. Create checkout on the server

Resolve the buyer from the authenticated session. For team purchases, verify
membership and billing permissions. Select the product or offer ID from a
server-side allowlist. Never accept a buyer ID, entitlement, price or redirect
origin supplied by the browser. Use a configured, trusted application origin.

```ts
import type { Pocketsflow } from 'pocketsflow';

export async function checkoutUrl(
  checkout: Pick<Pocketsflow['checkout'], 'create'>,
  userId: string,
  productId: string,
  origin: string,
) {
  const session = await checkout.create({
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
webhook route before the JSON middleware. Pass the signing secret from
server configuration, never from the request. For a Fetch API handler:

```ts
import { constructWebhookEvent, type WebhookEventPayload } from 'pocketsflow';

export async function handleWebhook(
  req: Request,
  secret: string,
  applyOnce: (event: WebhookEventPayload) => Promise<void>,
) {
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

## 5. Prove the integration locally

Use the project's test runner with network calls mocked. Cover these cases:

1. Capture the stubbed checkout request and assert its product ID, buyer
   reference and return URLs. A redirect alone must grant nothing.
2. Sign a synthetic event using the SDK's `generateWebhookSignatureHeader`
   and a fresh test-only secret. Pass the signature in
   `x-pocketsflow-signature-v2`. Replay the identical event and verify one
   grant. Modify the body without re-signing and verify rejection.
3. Exercise an unknown buyer, an unexpected product, a failed transaction
   and the matching refund, cancellation, balance or license limit.
4. Report changed files, test results and outstanding developer steps.
   Mark the hosted checkout untested unless the developer has confirmed it.

The developer owns account setup, test-mode credentials, webhook registration
and any live rollout. Provide the [test checkout guide](https://docs.pocketsflow.com/developers/quickstart)
for their manual verification. Local fixtures do not prove a hosted purchase.
