# Sell credits from your AI app (Next.js)

A working Next.js app that sells **credit packs** with Pocketsflow and spends
them on a paid feature. Pocketsflow is the merchant of record: cards, Apple Pay
and Google Pay, tax in the buyer's country, payouts to you.

- `app/api/buy/route.ts` opens a checkout tied to **your user id** (`clientReferenceId`).
- `app/api/pocketsflow/webhook/route.ts` verifies the signature and adds the
  pack's credits on `order.completed`, once per order, and takes them back on
  `order.refunded`.
- `app/api/generate/route.ts` is your paid feature: it spends 10 credits.
- `lib/ledger.ts` is the credits ledger (a JSON file here; swap in your database).

Before your first payment, connect payouts once in the dashboard
(**Payouts → Connect**). Until then the checkout says "User doesn't have a
payouts account connected", test mode included.

## Run it (5 minutes)

```bash
npx degit Pocketsflow/pocketsflow-sdk/examples/ai-credits-nextjs my-ai-app
cd my-ai-app && npm install
cp .env.example .env          # add your pk_test_ key
npm run setup                 # creates 3 packs, writes credits.config.json
npm run dev
```

Open http://localhost:3000 and buy a pack with the test card
`4242 4242 4242 4242` (any future date, any CVC).

To see credits land, Pocketsflow must reach your webhook:

- **Deployed:** `WEBHOOK_URL=https://yourapp.com/api/pocketsflow/webhook npm run setup`
  registers it and prints the signing secret for `POCKETSFLOW_WEBHOOK_SECRET`.
- **Local, no tunnel:** put any secret in `POCKETSFLOW_WEBHOOK_SECRET` and run
  `npm run test-webhook -- <your demo_user cookie> refund`. It sends signed
  `order.completed` (twice, to prove retries add nothing) and `order.refunded`.

## Go live

1. Switch the dashboard to live mode, make a `pk_live_` key, run `npm run setup`
   again with it (test and live products are separate), and register the live webhook.
2. Replace `lib/session.ts` with your real auth and `lib/ledger.ts` with your database.
3. Optional: turn on local currency (Settings -> Checkout) so buyers in Japan,
   Korea, India and elsewhere see their own currency.

Guide: https://docs.pocketsflow.com/developers/quickstart ·
Coding-agent prompts: [AGENTS.md](./AGENTS.md)
