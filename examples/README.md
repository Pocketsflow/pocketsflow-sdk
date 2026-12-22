# Examples: monetize your app with Pocketsflow

Starting a new app? `npx pocketsflow create my-app` gives you sign-in, a landing
page, your app and payments in one go. The examples here each show one payment
pattern on its own.

Three runnable templates. Copy one with `npx degit`, add a `pk_test_` key, run
`npm run setup`, and take a test payment in about 5 minutes.

| Template | For | Copy it |
| --- | --- | --- |
| [ai-credits-nextjs](./ai-credits-nextjs) | AI apps and APIs selling credit packs | `npx degit Pocketsflow/pocketsflow-sdk/examples/ai-credits-nextjs my-app` |
| [saas-subscription-nextjs](./saas-subscription-nextjs) | SaaS with monthly / yearly plans | `npx degit Pocketsflow/pocketsflow-sdk/examples/saas-subscription-nextjs my-app` |
| [license-keys-node](./license-keys-node) | Desktop apps, CLIs, plugins | `npx degit Pocketsflow/pocketsflow-sdk/examples/license-keys-node my-app` |

Leaving Lemon Squeezy with an app built on a starter kit?
[starter-kits/](./starter-kits) has a Pocketsflow payment processor for
Open SaaS and a drop-in for ShipFast.

Each folder has an `AGENTS.md` with a prompt you can paste into Claude Code,
Cursor, Codex or Windsurf to add the same thing to an app you already have.

Quickstart: https://docs.pocketsflow.com/developers/quickstart
