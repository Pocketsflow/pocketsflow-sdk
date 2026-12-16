# Notes for coding agents

This app sells credit packs through Pocketsflow (the `pocketsflow` npm package).

- Never parse the webhook body before verifying it: `constructWebhookEvent(rawText, req.headers, secret)`.
- The user is identified by `clientReferenceId` on the webhook, set when the checkout is created. Never match payments by email.
- Grant credits once per `order.id` (`lib/ledger.ts` `grantCredits` is idempotent). Webhooks are retried.
- `credits.config.json` maps Pocketsflow product ids to credits. `npm run setup` writes it.
- Keys: `pk_test_` while building. Test and live products are separate.
- Docs: https://docs.pocketsflow.com/api-reference/ai-app-credits

## Prompt: add this to an existing app

```text
Add Pocketsflow credit packs to this app, following
https://github.com/Pocketsflow/pocketsflow-sdk/tree/main/examples/ai-credits-nextjs
1. npm install pocketsflow. Read POCKETSFLOW_API_KEY and POCKETSFLOW_WEBHOOK_SECRET from env.
2. Create 3 products (100 credits $2.99, 500 $9.99, 2,000 $29.99) with
   pocketsflow.products.create and store a productId -> credits map.
3. Add a server route that calls pocketsflow.checkout.create({ productId,
   clientReferenceId: <signed-in user id>, successUrl, cancelUrl }) and redirects to url.
4. Add a webhook route: verify with constructWebhookEvent on the raw body, then on
   order.completed add the pack's credits to the user in clientReferenceId once per
   order.id; on order.refunded take them back once.
5. Spend credits in my paid feature and answer 402 when the balance is too low.
Use my existing database and auth. Stay in test mode.
```

## Plugin

Claude Code: `/plugin marketplace add Pocketsflow/pocketsflow-sdk` then `/plugin install pocketsflow@pocketsflow` adds the `add-payments` skill and the Pocketsflow MCP server.
