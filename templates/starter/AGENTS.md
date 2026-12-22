# For AI agents working in this app

Next.js (App Router, TypeScript, Tailwind 4), Better Auth, Kysely, Pocketsflow payments. SQLite in `.data/app.db` on this computer, Postgres when `DATABASE_URL` is set.

- **Products and prices live in `pocketsflow.json`.** After a change, run `npm run setup`. Never write ids by hand and never hard-code a price in a page.
- **A buy button is a link**: `<a href="/checkout/<key>?every=monthly">`. Use `<a>`, not `<Link>`: the route opens a checkout, so it must not be prefetched.
- **Guard paid work on the server**: `hasPaid(user.id)` for plans and one-time products, `spendCredits(user.id, n)` for credits, both in `lib/billing.ts`. Copy `app/api/run/route.ts`. Hiding a button is not a check.
- **Signed-in user**: `requireUser("/path")` in pages, `currentUser()` in route handlers.
- **Access changes only in the webhook** (`app/api/pocketsflow/webhook/route.ts`), never on the return page: anyone can open that address. It must read the raw body before parsing and stay safe to receive twice.
- **After paid work, call `recordUse(user.id, { name, credits })`** from `lib/usage.ts`: the chart and the list on the home page read it.
- New tables go in `lib/db.ts` (type) and `lib/migrate.ts` (create). They are made when the server starts.
- `POCKETSFLOW_API_KEY` stays on the server. Work with a `pk_test_` key.
- Try the payment code without paying: `npx pocketsflow trigger order.completed` with the app running.

More: https://docs.pocketsflow.com/llms.txt
