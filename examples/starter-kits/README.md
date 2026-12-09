# Pocketsflow for SaaS starter kits

Lemon Squeezy stops taking payments, renewals included, on 31 March 2027.
If your app started from a starter kit, these adapters swap its payments to
Pocketsflow without touching the rest of the kit. Pocketsflow is a Merchant
of Record too: it collects and pays sales tax and VAT for you.

| Kit | What's here | Copy it |
| --- | --- | --- |
| [Open SaaS](./open-saas) (Wasp) | A `pocketsflow` payment processor next to Stripe, Lemon Squeezy, Polar and Paddle | `npx degit Pocketsflow/pocketsflow-sdk/examples/starter-kits/open-saas/src/payment/pocketsflow src/payment/pocketsflow` |
| [ShipFast](./shipfast) (Next.js) | Drop-in for `libs/stripe.js` / `libs/lemonsqueezy.js`, the checkout and portal routes and the webhook (MongoDB and Supabase) | `npx degit Pocketsflow/pocketsflow-sdk/examples/starter-kits/shipfast pocketsflow-shipfast` |

Using another kit, or your own app? The
[SaaS subscription template](../saas-subscription-nextjs) shows the same
three pieces in plain Next.js, and its `AGENTS.md` has a prompt you can paste
into Claude Code, Cursor or Codex.

## The same three pieces in every kit

1. **Checkout with your user id.** `checkout.create({ productId, clientReferenceId: user.id })`
   returns a hosted checkout `url`. `productId` is a product (one-time) or a
   subscription offer.
2. **Webhook decides access.** Every order and subscription webhook carries
   your `clientReferenceId`. Verify it with `constructWebhookEvent()`.
3. **Read state by your user id.** `subscribers.list({ clientReferenceId })`
   returns that user's subscriptions with `status`, `currentPeriodEnd`,
   `cancelAtPeriodEnd` and the billing `portalUrl` (update card, cancel,
   resume).

## Your Lemon Squeezy subscribers move too

Import them in the dashboard (**Import -> Lemon Squeezy**): each subscriber
gets a link to keep their price and renewal date, adds a card once, and
nothing is charged until Lemon Squeezy would have charged them.

Moved subscribers don't have your user id yet. Link each one once, by email:

```ts
const { subscribers } = await pocketsflow.subscribers.list({ email: user.email });
for (const s of subscribers.filter((s) => !s.clientReferenceId)) {
  await pocketsflow.subscribers.update(s._id, { clientReferenceId: user.id });
}
```

Guide: https://www.pocketsflow.com/migrate/lemon-squeezy
