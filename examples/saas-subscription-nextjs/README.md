# Sell a SaaS subscription (Next.js)

A working Next.js app with a **Free** and a **Pro** plan (monthly and yearly),
billed by Pocketsflow. Pocketsflow is the merchant of record: recurring
billing, failed-payment retries, tax, invoices and a self-service billing
portal for your customers.

- `app/api/subscribe/route.ts` opens the checkout for a plan, tied to your user id.
- `app/api/pocketsflow/webhook/route.ts` keeps access in sync from signed
  `customer.subscription.*` events (created, past_due, recovered, cancel
  scheduled, paused, canceled).
- `app/api/pro-feature/route.ts` is a paid feature: 403 without an active plan.
- The page links the buyer's **billing portal** (`portalUrl`) to change card or cancel.

Before your first payment, connect payouts once in the dashboard
(**Payouts → Connect**). Until then the checkout says "User doesn't have a
payouts account connected", test mode included.

## Run it (5 minutes)

```bash
npx degit Pocketsflow/pocketsflow-sdk/examples/saas-subscription-nextjs my-saas
cd my-saas && npm install
cp .env.example .env          # add your pk_test_ key
npm run setup                 # creates Pro monthly + yearly, writes plans.config.json
npm run dev
```

Subscribe with the test card `4242 4242 4242 4242`.

To see Pro unlock, Pocketsflow must reach your webhook:

- **Deployed:** `WEBHOOK_URL=https://yourapp.com/api/pocketsflow/webhook npm run setup`
  registers it and prints the secret for `POCKETSFLOW_WEBHOOK_SECRET`.
- **Local, no tunnel:** `npm run test-webhook -- <your demo_user cookie> created,past_due,recovered,deleted`
  plays a subscription's whole life with signed events.

## Rules the webhook follows

| Event | Access |
| --- | --- |
| `customer.subscription.created` | Grant |
| `customer.subscription.updated` | Follow `subscriptionCustomer.active` (past_due = off, recovered = on) |
| `customer.subscription.pause` | Keep (only charging stops) |
| `customer.subscription.resumed` | Grant |
| `customer.subscription.deleted` | Revoke |

Each event is applied once (retries reuse the event id).

Guide: https://docs.pocketsflow.com/developers/quickstart ·
Coding-agent prompts: [AGENTS.md](./AGENTS.md)
