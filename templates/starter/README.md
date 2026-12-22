# {{name}}

A Next.js app with sign-in, a landing page, your app behind it and payments. Made with `npx pocketsflow create`.

```bash
npm run dev      # the app on localhost:3000, with test payments arriving live
```

Make an account, open **Billing** and pay with `4242 4242 4242 4242`, any date in the future and any code. Test payments never charge a card.

## Where things are

| | |
| --- | --- |
| `pocketsflow.json` | Your name, headline, products and prices |
| `app/page.tsx` | The landing page |
| `app/(app)/dashboard/page.tsx` | Your app, for signed-in people |
| `app/(app)/billing/page.tsx` | Plan, credits, license keys, payments |
| `app/(app)/account/page.tsx` | Name and password |
| `app/globals.css` | Your colours. Change `--brand` and the rest follows |
| `app/api/run/route.ts` | A paid feature to copy: checks who paid, or takes a credit |
| `lib/auth.ts` | Sign-in, with [Better Auth](https://www.better-auth.com) |
| `lib/billing.ts` | `hasPaid(userId)`, `spendCredits(userId, amount)` |
| `lib/usage.ts` | `recordUse(userId, …)`, which fills the chart on the home page |
| `app/api/pocketsflow/webhook/route.ts` | Turns payments, renewals, cancellations and refunds into access |

## Change what you sell

Edit `pocketsflow.json` and run `npm run setup`. The landing page, the billing page and your Pocketsflow account follow. When you change the price of a plan, people already on it keep their old price.

| `type` | Fields |
| --- | --- |
| `subscription` | `price: { "monthly": 19, "yearly": 190 }` (one or both), `trialDays` |
| `credits` | `price`, `credits` |
| `one-time` | `price` |
| `license` | `price`, `devices` |

Every product also takes `description` and `features`.

## Sign in with Google or GitHub

Put the client id and secret in `.env`. The button shows up by itself. The redirect address to give them is `APP_URL/api/auth/callback/google` (or `github`).

## Go live

1. Get a Postgres database and set `DATABASE_URL`. The tables are made when the app starts.
2. Deploy, with `APP_URL`, `BETTER_AUTH_SECRET` and `DATABASE_URL` set to the real values.
3. Get a live key in Developers → API keys. Run `POCKETSFLOW_API_KEY=pk_live_... npm run setup` once, and commit `pocketsflow.json`.
4. Run `npx pocketsflow login --live`, then `npx pocketsflow webhook https://yourapp.com --live`. Set its secret and the live key on your host.
5. Set `RESEND_API_KEY` and `EMAIL_FROM`, so "Forgot it?" sends real emails.

Docs: https://docs.pocketsflow.com/developers/cli
