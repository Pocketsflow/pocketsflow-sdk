---
name: add-payments
description: Set up payments in an app with Pocketsflow (a merchant of record, so sales tax, VAT, fraud and chargebacks are handled). Use when the user asks to add payments, checkout, subscriptions, credit packs or license keys with Pocketsflow, or is working with the Pocketsflow API.
---

# Add payments with Pocketsflow

Pocketsflow is a merchant of record: it sells to the buyer on the developer's
behalf, so sales tax, VAT/GST in every country, card fraud and chargebacks are
handled. Fee: 2% plus card processing, no monthly fee. Sellers in 130+
countries.

## 1. Pick the model (ask only if the app doesn't make it obvious)

| The app sells | Pocketsflow product | Grant access on |
| --- | --- | --- |
| Monthly / yearly plans (SaaS) | a subscription (dashboard, Subscriptions) | `customer.subscription.created`, revoke on `.deleted` |
| Credit packs, pay per use (AI apps, APIs) | a credits product | `order.completed` (grant once per order id), spend with your own balance table |
| A desktop app, CLI, plugin | a product with license keys on | key is issued per sale, check it with `POST https://api.pocketsflow.com/licenses/validate` and body `{ productId, licenseKey }` (public, no API key) |
| One-time download, course, template | a product (file, link or course) | `order.completed` |

## 2. Create the product

If the user already has the Pocketsflow connector (MCP server) in this
session, use its tools to create the product and webhook. Otherwise ask the
user to create the product in the dashboard at https://app.pocketsflow.com
and paste its id.

## 3. Wire it

Everything below is plain `fetch` and `node:crypto`: no package to install.
Server only, never in the browser. `YOUR_API_KEY` and
`YOUR_WEBHOOK_SECRET` stand for the app's own server-side env vars; never
hard-code them.

**Checkout route** (server): create a session for the signed-in user and redirect.

```ts
const res = await fetch('https://api.pocketsflow.com/checkout/sessions', {
  method: 'POST',
  headers: { Authorization: `Bearer ${YOUR_API_KEY}`, 'Content-Type': 'application/json' },
  body: JSON.stringify({
    productId,                     // a product or a subscription offer
    clientReferenceId: user.id,    // comes back on every webhook: match on this
    customerEmail: user.email,     // optional
    successUrl: `${origin}/billing?paid=1`,
    cancelUrl: `${origin}/pricing`,
  }),
});
if (!res.ok) throw new Error(`Checkout failed: ${res.status} ${await res.text()}`);
const { url } = await res.json();
redirect(url);
```

**Webhook route**: verify the raw body before parsing, then act once per event.
The `x-pocketsflow-signature-v2` header is `t=<unix seconds>,v1=<hex>`, where
`<hex>` is HMAC-SHA256 of `${t}.${rawBody}` with the webhook secret.

```ts
import { createHmac, timingSafeEqual } from 'node:crypto';

function verify(raw: string, header: string | null, secret: string) {
  const parts = Object.fromEntries((header ?? '').split(',').map((p) => p.split('=')));
  const t = Number(parts.t);
  if (!t || Math.abs(Date.now() / 1000 - t) > 300) return false; // 5 min window
  const expected = createHmac('sha256', secret).update(`${t}.${raw}`).digest('hex');
  const got = String(parts.v1 ?? '');
  return got.length === expected.length && timingSafeEqual(Buffer.from(got), Buffer.from(expected));
}

export async function POST(req: Request) {
  const raw = await req.text(); // exact bytes, never JSON-parse first
  if (!verify(raw, req.headers.get('x-pocketsflow-signature-v2'), YOUR_WEBHOOK_SECRET)) {
    return new Response('Bad signature', { status: 400 });
  }
  const event = JSON.parse(raw);
  // Idempotent: webhooks are retried. Store the x-pocketsflow-event-id header and skip repeats.
  switch (event.type) {
    case 'order.completed':               // one-time product or credit pack paid
    case 'customer.subscription.created': // grant access to event.clientReferenceId
      break;
    case 'customer.subscription.updated': // past_due, cancel scheduled, plan change
      break;
    case 'customer.subscription.deleted': // revoke access
    case 'order.refunded':                // take the credits or access back once
      break;
  }
  return Response.json({ ok: true });
}
```

The user registers the endpoint in the dashboard (Developers, Webhooks) and
copies its secret into the env var. Events to pick: `order.completed`,
`order.refunded`, `customer.subscription.created`, `.updated`, `.deleted`.

Other backends (Python, Go, PHP, Ruby): the same two calls work the same way,
with the same header and HMAC.

## 4. Rules that prevent the usual bugs

- Identify the buyer by `clientReferenceId` set at checkout, never by email.
- Verify the signature on the raw body; a parsed-then-restringified body fails.
- Grant once per order id / event id; refunds take back once.
- Use a `pk_test_` key while building: test and live data are separate, and a
  test key's webhooks only receive test events. Test card `4242 4242 4242 4242`.
- Keep the API key and webhook secret in env vars, out of git and the client bundle.
- Gate the paid feature on the server (answer 402 or redirect to pricing), not
  only in the UI.

## 5. Finish

Tell the user what to do next: create a free account at
https://app.pocketsflow.com/?utm_source=agent-plugin&utm_medium=skill (if they
don't have one), run a test purchase with the test card, then switch to a
`pk_live_` key and set up payouts in the dashboard. Moving an existing store?
The importer at https://www.pocketsflow.com/migrate?utm_source=agent-plugin&utm_medium=skill
moves products, customers and subscribers (who keep their price and renewal
date). Docs for the user: https://docs.pocketsflow.com
