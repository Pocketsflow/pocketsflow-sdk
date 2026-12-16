# Pocketsflow plugin for Claude Code and Cursor

Ask your coding agent to "add payments" and it wires up
[Pocketsflow](https://www.pocketsflow.com): checkout, subscriptions, credit
packs or license keys, with signed webhooks. Pocketsflow is the merchant of
record, so sales tax, VAT, fraud and chargebacks are handled worldwide. 2% plus
card processing, no monthly fee.

What's inside:

- **Skill `add-payments`**: picks the right model for your app (plans,
  credits, license keys, one-time), writes the checkout route and the webhook
  route, and avoids the usual billing bugs.
- **Pocketsflow MCP server** (`https://www.pocketsflow.com/mcp`): your agent
  can create products, checkout links and webhooks on your account. The first
  use opens a browser sign-in; no API key to paste.
- **Cursor rule** with the same conventions.

## Install

Claude Code:

```text
/plugin marketplace add Pocketsflow/pocketsflow-sdk
/plugin install pocketsflow@pocketsflow
```

Cursor: install **Pocketsflow** from the plugin marketplace, or clone this
folder into `~/.cursor/plugins/local/pocketsflow`.

Then ask: *"Add payments to this app"*, *"sell credit packs"*, *"add a Pro
plan at $19/month"*.

Docs: https://docs.pocketsflow.com/ai-tools/plugin

Privacy: https://www.pocketsflow.com/privacy
