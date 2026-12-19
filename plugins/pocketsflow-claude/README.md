# Pocketsflow plugin for Claude Code

Ask Claude to "add payments" and it wires up
[Pocketsflow](https://www.pocketsflow.com): checkout, subscriptions, credit
packs or license keys, with signed webhooks. Pocketsflow is the merchant of
record, so sales tax, VAT, fraud and chargebacks are handled worldwide.

What's inside:

- **Skill `add-payments`**: picks the right model for your app (plans,
  credits, license keys, one-time), writes the checkout route and the webhook
  route, and avoids the usual billing bugs.

The plugin is a skill only: it adds no server and runs nothing on your
machine. If you already use the Pocketsflow connector in Claude, the skill
uses it to create products and checkout links; otherwise it writes
plain `fetch` calls and the dashboard does the rest. No package to install.

## Install

```text
/plugin marketplace add Pocketsflow/pocketsflow-sdk
/plugin install pocketsflow@pocketsflow
```

The Cursor version of this plugin lives in [`../pocketsflow`](../pocketsflow).

Docs: https://docs.pocketsflow.com/ai-tools/plugin

Privacy: https://www.pocketsflow.com/privacy
