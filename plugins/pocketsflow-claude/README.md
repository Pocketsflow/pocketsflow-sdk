# Pocketsflow plugin for Claude Code

Ask Claude to "add payments" and it wires up
[Pocketsflow](https://www.pocketsflow.com): checkout, subscriptions, credit
packs or license keys, with signed webhooks. Pocketsflow is the merchant of
record, so sales tax, VAT, fraud and chargebacks are handled worldwide.

What's inside:

- **Skill `add-payments`**: picks the right model for your app (plans,
  credits, license keys, one-time), writes the checkout route and the webhook
  route, and avoids the usual billing bugs.
- **Pocketsflow MCP server** (`https://www.pocketsflow.com/mcp`): Claude can
  create products, checkout links and webhooks on your account. The first use
  opens a browser sign-in (OAuth). The plugin never reads API keys from your
  machine.

## Install

```text
/plugin marketplace add Pocketsflow/pocketsflow-sdk
/plugin install pocketsflow@pocketsflow
```

The Cursor version of this plugin lives in [`../pocketsflow`](../pocketsflow).

Docs: https://docs.pocketsflow.com/ai-tools/plugin

Privacy: https://www.pocketsflow.com/privacy
