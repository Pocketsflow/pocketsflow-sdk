# Notes for coding agents

This app sells subscriptions through Pocketsflow (the `pocketsflow` npm package).

- A subscription offer id goes in `checkout.create({ productId })`, same as a product id.
- `clientReferenceId` (your user id) is replayed on every subscription webhook.
- Key subscriptions on `subscriptionCustomerId` (one buyer's one subscription), not on email.
- Gate access on `subscriptionCustomer.active`. Pause keeps access; `deleted` revokes it.
- De-duplicate on the event `id`. Verify with `constructWebhookEvent` on the raw body.
- `portalUrl` is the buyer's billing portal: link it as "Manage billing".
- Docs: https://docs.pocketsflow.com/api-reference/subscriptions-quickstart

## Prompt: add this to an existing app

```text
Add Pocketsflow subscriptions to this app, following
https://github.com/Pocketsflow/pocketsflow-sdk/tree/main/examples/saas-subscription-nextjs
1. npm install pocketsflow. Read POCKETSFLOW_API_KEY and POCKETSFLOW_WEBHOOK_SECRET from env.
2. Create a Pro plan with pocketsflow.subscriptionOffers.create: $19 monthly and $190 yearly.
3. Add a server route that calls pocketsflow.checkout.create({ productId: <offer id>,
   clientReferenceId: <signed-in user id>, successUrl, cancelUrl }) and redirects to url.
4. Add a webhook route: verify with constructWebhookEvent on the raw body; store one row per
   subscriptionCustomerId with my user id (from clientReferenceId), status, active and portalUrl.
   created/updated: copy subscriptionCustomer; pause: keep access; resumed: grant; deleted: revoke.
   Skip event ids already processed.
5. Gate my paid features on that row's active flag and show a "Manage billing" link to portalUrl.
Use my existing database and auth. Stay in test mode.
```

## Plugin

Claude Code: `/plugin marketplace add Pocketsflow/pocketsflow-sdk` then `/plugin install pocketsflow@pocketsflow` adds the `add-payments` skill and the Pocketsflow MCP server.
