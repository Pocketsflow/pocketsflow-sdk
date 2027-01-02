# Changelog

## 3.45.0

### Added

- `taxCategory` on products and subscriptions: what it is (a download, a video
  course, software, coaching and more), which decides the US sales tax your
  buyers pay. Until you set it, the type is guessed.

## 3.44.0

### Added

- `pageSections` on products and subscriptions: the sections of the page under
  the offer. Reasons to buy (`benefits`), a before and after slider
  (`compare`), pictures with text (`stories`), what the buyer gets (`inside`),
  a few words about you (`about`) and questions (`faq`), all plain text.
  Sending it replaces every section, `null` removes them all.

## 3.43.1

### Changed

- The docs name today's plans: Free, Pro (`tier2`), Business (`tier3`), Volume
  (`volume`, 1% platform fee) and Zero (`volume_max`, no platform fee). No plan
  id and no method changed.
- Features that are free on every plan are no longer marked as paid.
- `pocketsflow flowy` and `pocketsflow topup` show Flowy tokens like the
  dashboard does, 1,000 times bigger. What you have and what things cost is the
  same, and the API's own fields are unchanged.

## 3.43.0

### Added

- `subdomain` on products and subscriptions: the subdomain of its buyer links,
  on its page, checkout, receipts and emails. One of the extra subdomains you
  claimed in Settings → Domains; leave it empty to use your main one.

## 3.42.0

### Added

- `supportEmail` on products and subscriptions: the email its buyers write to,
  on receipts, invoices and checkout reminders. Leave it empty to use the
  business's support email.

## 3.41.0

### Added

- `brandName` on products and subscriptions: the business name buyers read on
  its page, checkout, receipts and thank-you page (60 characters at most).
  Leave it empty to use the business's name.

## 3.40.0

### Added

- `amount` on `checkout.create()`: charge any amount on one pay-what-you-want
  product, for example a $37.50 top-up. It is in the product's currency, not
  cents.

## 3.39.0

### Added

- `statementDescriptor` on products and subscriptions: the name the buyer sees
  on their card statement (17 characters at most). Leave it empty to use the
  business's name.

## 3.38.0

### Added

- Checkout layout A/B tests take 12 more layouts: `duo`, `window`, `drawer`,
  `spotlight`, `ticket`, `receipt`, `ledger`, `poster`, `magazine`, `story`,
  `bento` and `express`.

## 3.37.0

### Added

- `pageFacts` on products and subscriptions: the short lines next to the Buy
  button. `hidden` leaves out lines we write from the product, `custom` adds
  your own (6 at most, 60 characters each).
- `design` on products: the page's look, 1 to 39.
- `ctaCustomText` on products and subscriptions.

### Fixed

- `design` on subscriptions is a number, not an object.

## 3.36.0

### Added

- License keys that expire. `licenseKeys.validDays` on a product is how many
  days each key works after the purchase (a 30-day pass, a one-year license);
  `null` means it never expires.
- `licenses.extend(id, { days })` gives a key with an end date more time.
  Without `days` it adds the length the key was sold with.
- `expiresAt`, `expired` and `validDays` on your keys, and `expiresAt` on
  `licenses.import()` rows.
- `licenses.validate()` and `licenses.activate()` answer `expiresAt`, the status
  `expired` and the code `license_expired`.
- `licenseKey` is typed on webhook events (`OrderLicenseKey`), with its
  `expiresAt`.

## 3.35.2

### Changed

- `subscriptionOffers.create()` and `subscriptions.updateUsagePricing()`
  document the API's new answer for a price that can't be charged:
  `400 price_below_minimum` when a published offer is priced over 0 and under
  1.00 per period. On per-seat offers the price times the minimum seats
  counts.

## 3.35.1

### Changed

- `products.create()` and `products.update()` document the API's new answer for
  a price that can't be charged: `400 price_below_minimum` when a published
  product is priced over 0 and under 1.00 in its currency. Such a product used
  to go live and fail at the checkout. Use 0 for a free product.

## 3.35.0

### Added

- `enterprise.audit.list()` takes `who` (`team`, `subaccounts`, `all`) and
  `userId`: what your sub-accounts do in your app (sign-ups, sign-ins,
  products, refunds, withdrawals) beside your team's changes. Their rows have
  the actor type `subaccount`, and `targetLabel` names what they touched.
  Without `who` the answer is your team's log, as before.

## 3.34.1

### Changed

- `subscribers.resume()` documents the API's new answer when a resume can't be
  done: `502 SUBSCRIPTION_RESUME_FAILED`, with nothing changed. The API used to
  answer `200` there while the subscription was still set to cancel.

## 3.34.0

### Added

- `marketing.photos()`: our photos by topic, for behind a slide's words. They're
  on every plan and cost nothing. `marketing.update()` takes one as `imageUrl`
  on a slide.
- A slide has `card` when its picture is shown whole, on a card above the words
  (your product's own). `media.picture` is the last picture AI made for a post.
- `filesVersion` on a post whose files aren't made yet.
- `marketing.create()` takes `channels`, so your own words go to every network
  you connected, not only X, and `xLink` for the tracked link in the X post.
- `attachments` on a post you wrote: the photos or the video you put on it in
  the dashboard.
- `fix` on a network's answer when a post didn't go out: `connect`, `change`,
  `retry` or `check`.

### Changed

- A post can only be scheduled on connected accounts. `marketing.create()` and
  `marketing.update()` answer `409 MARKETING_CONNECT_FIRST` when one isn't, so
  nothing is planned that can't go out.
- A post you wrote goes out by itself, with or without a picture. For one Flowy
  wrote, opening Marketing in the dashboard makes its files (`filesReady`).
- `postedAt` is also there on a post that's up on some of its networks while
  others still have to take it.

## 3.33.0

### Added

- `marketing.get()` answers `offer` while Marketing isn't on: the plans it
  starts with, monthly and yearly, and the free days.
- `x.trial` has `plan`, `interval` and `price`: what the card is charged when
  the trial ends.

### Changed

- All of Marketing now needs its 14-day free trial (with a card, in the
  dashboard) or a paid plan, not only posting. Without it you can still read
  and delete posts; everything else answers `403 MARKETING_PLAN_REQUIRED`.
- `x.trial.xPosts` and `x.trial.pricePerMonth` are deprecated. Read `x.limit`
  and `x.trial.price` instead.

## 3.32.0

### Added

- `marketing.create()`: save a post in your own words and schedule it. It goes
  out on X exactly as written, with no AI and no tokens. `own` on a post says
  you wrote it, and `marketing.update()` takes `picture` for those.
- `x.trial` has `pricePerMonth`, `card` and `canceled`.

### Changed

- Marketing's free trial now takes a card and starts in the dashboard. Posting
  and connecting accounts need the trial or a paid plan.

## 3.31.0

### Added

- `marketing.generate()` takes `language`, to write posts in another language
  than your account's.

## 3.30.0

### Added

- `marketing`: write posts, carousels and reels for your products
  (`marketing.generate()`), edit and schedule them (`marketing.update()`),
  make AI pictures and videos (`marketing.media`), and read clicks, sales and
  what each network answered (`marketing.get()`). Social accounts are
  connected in the dashboard. The Free plan has a 14-day trial of posting to X,
  in `x.trial`.
- `Plan.xPostsPerMonth`: Marketing posts to X included each month.

## 3.29.0

### Added

- `npx pocketsflow create [folder]`: a new Next.js app with sign-in (Better
  Auth), a landing page, the app, a billing page and payments. It asks what you
  sell (subscriptions, credits, one-time products, license keys), the prices,
  monthly or yearly and the free trial, then creates the products in your
  account in test mode. Every answer is also a flag, for scripts and agents.
- `npx pocketsflow` on its own opens a menu with everything the CLI does.
- `flowy`: chat with Flowy in the terminal. It answers from your sales and
  products, and changes something only after you say yes. `topup` buys more
  tokens.
- `listen`: real payment events from your account, delivered to localhost and
  signed with your app's own secret. No tunnel, and nothing left behind.
- `stats`, `orders`, `customers`, `balance`, `products` and `link`, with
  `--json` for scripts.
- `login`, `logout` and `whoami`: sign in once, in test or live mode.

### Changed

- The CLI has a new look: one connected line of steps, lists you can filter by
  typing, and plain text when it is piped.

## 3.28.1

### Added

- `EnterpriseVerificationIssueReason` has `document_side_missing`: the photo of
  the front or the back of the ID is missing.

### Changed

- `document_type_not_supported` means this ID can't be accepted and the seller
  should use a different valid ID. It says nothing about their country.

## 3.28.0

### Added

- `pocketsflow setup` and `init --agent` generate local payment integrations
  for Next.js, Express and Node. Includes an offline preview, signed simulation,
  dry runs, machine-readable plans and conflict checks.
- SDK helpers `createPaymentHandlers`, `servePaymentRoute` and `PAYMENT_PATHS`
  for server-authenticated checkout, signed webhooks and order or subscription
  state transitions. Optional Clerk and PostgreSQL adapters.
- `pocketsflow connect --product <id>` links an existing test offer through
  interactive browser sign-in after the developer reviews the scaffold.

### Changed

- Bare non-interactive `init` now runs local setup. The interactive wizard and
  explicit account options remain available. Review existing automation before
  switching to `init --yes`, which can publish products.
- Webhook registration includes subscription pause and resume events. The CLI
  no longer prints the signing secret to the terminal.

## 3.27.0

### Added

- Enterprise ID check issues: `EnterpriseSubAccount.verificationIssues` (why
  a refused seller's ID check was declined, as last read) and
  `EnterpriseSubAccountDetail.profile.verificationIssues` +
  `verificationIssuesKind` (`refused` or `needs_more`, read live), typed as
  `EnterpriseVerificationIssue` (`code` + `reason`).
- Enterprise webhook event `subaccount.verification_refused`, sent once per
  new set of refusal reasons, with the sub-account and `verificationIssues`.

## 3.26.1

### Changed

- `OrderPaymentFee.key` adds `currency_conversion` (the 1% charged when the
  buyer's card is in another currency than the one charged; it used to be
  folded into `dispute_prevention`) and `dispute` (a dispute or dispute
  alert fee charged after the sale), matching the API.

## 3.26.0

### Added

- Credit packs (an AI app's 100 / 500 / 2,000 credits): `Product.creditPack`
  (`{ enabled, credits }`, the credits the product's own price grants),
  `ProductVariant.credits` and `CreateVariantParams.credits` (each pack's
  credits).
- `WebhookEventPayload.credits` (`OrderCredits`): how many credits an
  `order.completed` of a credit pack bought, the pack's `variantId` and
  `source` (`variant` or `product`).
- `LicenseValidation.credits`: the credits a key sold with a pack grants.
  Add them on the activate that answers `201`.
- `products.getCreditPacks(id)` and `products.setCreditPacks(id, { packs,
  delivery })` (`GET` / `PUT /products/{id}/credit-packs`): read or replace
  a credits product's packs in one call.
- Types `ProductCreditPack`, `OrderCredits`, `CreditPack`, `CreditPacks` and
  `SetCreditPacksParams`.

## 3.25.0

### Added

- Credit-based checkout free trial: `CreditAutoRefill.trialCreditCents` on
  products. Buyers save a card on the checkout (nothing is charged) and start
  with that much free credit; auto-refill charges the card once the balance
  drops below `thresholdCents`. One free trial per buyer email per product.
- `CreditAccount.trialStartedAt` and `CreditAccount.trialCreditCents`.
- Webhook event `credit.trial.started`.

## 3.24.1

### Added

- `EnterpriseBrand.font`: the typeface of your seller app and Enterprise
  Admin, `'geist'` (default), `'satoshi'` or `'inter'`. Set it with
  `enterprise.settings.setBrand({ brand: { font: 'satoshi' } })`.

## 3.24.0

### Added

- Credit-based checkout refill threshold: `CreditAutoRefill.thresholdCents`
  on products and subscriptions. The saved card is charged when a buyer's
  balance drops **below** it (0 or absent = when it reaches zero, as before).
- `credits.setAutoRefill(id, { thresholdCents, topOffCents })`: give one
  buyer their own refill rule (`PATCH /credits/accounts/{id}/auto-refill`,
  `money` scope). `null` puts a field back to the product's.
- `CreditAccount` gains `refillHeld`, `refillThresholdCents`,
  `refillTopOffCents` and `autoRefill` (the rule the balance runs on).
- Types `CreditAccountAutoRefill` and `SetCreditAutoRefillParams`.

## 3.23.3

### Added

- `WeeklyReport.tips`: the weekly sales report's one or two "Try this week"
  tips, most useful first (`nextStep` stays, and is the first). Optional.
- `WeeklyReportNextStepId` gains `'flash-sale'` and `'add-pixel'`.

### Changed

- The weekly report is now the Monday sales report: it goes out every
  Monday at 08:00 UTC, only after a week with a paid sale. Doc comments
  updated; no breaking change.

## 3.23.2

### Added

- `TrackingPixels` gains `googleAdsId` + `googleAdsPurchaseLabel` (Google
  Ads purchase conversions), `quoraPixel`, `taboolaPixel` and
  `outbrainPixel`, so `users.updateTrackingPixels()` can set the new
  platforms. All optional.

## 3.23.1

### Changed

- `pageTheme` and `checkoutTheme` now default to `"system"`: product pages
  and checkouts follow each buyer's device unless you set `"light"` or
  `"dark"`. Types unchanged; doc comments updated.

## 3.23.0

### Added

- `subscribers.list({ clientReferenceId })`: your user's subscriptions, by
  the `clientReferenceId` you passed to `checkout.create()`, newest first.
  No Pocketsflow id to store in your database.
- `Subscriber` gains `clientReferenceId`, `currentPeriodEnd` (the next
  renewal, or the end of access when `cancelAtPeriodEnd` is set), `paused`
  and `quantity`. All optional: older APIs leave them out.
- `subscribers.update(id, { clientReferenceId })`: link a subscriber that
  has none (moved from Lemon Squeezy, or bought from your storefront) to
  your user, or clear it with `null`. Type `UpdateSubscriberParams`.
- `examples/starter-kits/`: Pocketsflow payments for SaaS starter kits
  leaving Lemon Squeezy: an Open SaaS payment processor and a ShipFast
  drop-in (MongoDB and Supabase).

## 3.22.1

### Fixed

- `npx pocketsflow init`: when the app already running on port 3000 refuses
  the test event (another app, or a dev server started before the new
  `.env.local`), it now says so and how to fix it, instead of a check mark
  next to the HTTP error.

## 3.22.0

### Added

- **`npx pocketsflow init`**: one command sets up payments in an app. It
  signs you in through the browser (or takes a pasted key) and gets a
  test-mode API key, creates a product (one-time, monthly or yearly) or uses
  one you have, writes `/api/checkout` and a signed `/api/pocketsflow/webhook`
  route for Next.js (App or Pages Router) or Express, installs the package,
  saves `POCKETSFLOW_API_KEY`, `POCKETSFLOW_WEBHOOK_SECRET` and
  `POCKETSFLOW_PRODUCT_ID` in `.env.local` / `.env` (kept out of git), then
  opens a test checkout and sends your dev server a signed test event.
  `--live`, `--key`, `--product`, `--url`, `--yes` and more: `--help`.
- `npx pocketsflow trigger [event]`: send a signed `order.completed`,
  `order.refunded` or `customer.subscription.*` test event to your local
  webhook route, no tunnel or payment needed.
- `npx pocketsflow webhook <url>`: register your deployed app's webhook,
  have Pocketsflow send it a test event, and save its signing secret.

## 3.21.0

### Added

- `referrals.stats()` and `referrals.referred()` type the revenue share's
  earnings in full: `ReferralRevshare.paidCents` / `paid` (paid out to you)
  and `totalCents` / `total` (paid and pending together), next to
  `pendingCents` / `pending`. `earnedCents` / `earned` stay and equal the
  paid-out amount. Each `ReferredStore` adds `salesCount` (its live,
  unrefunded sales that earned you a cut) and `totalCents` / `total` (what
  they earned you). All new fields are optional: older APIs leave them out.
## 3.20.0

### Added

- `orders.refund(id, { reason? })`: refund an order in full with the seller
  in control. At or under their auto-approve limit it is refunded at once
  (`status: 'refunded'`); otherwise it waits for their approval
  (`status: 'pending_approval'`, they are emailed, it expires in 7 days).
  An API key can never approve a refund. Types `RefundOrderParams` and
  `RefundOrderResult`.
- `refundRequests.list({ status? })` and `refundRequests.get(id)`: follow a
  refund you asked for (`pending`, `processing`, `refunded`, `declined`,
  `failed`, `expired`). Types `RefundRequest`, `RefundRequestStatus`,
  `ListRefundRequestsParams` and `RefundRequestsResponse`.
- `apiActivity.list()`: the agent activity log. Every write made with your
  API keys, by your code or an AI over MCP: the key and app, the MCP tool,
  the object and each changed field before and after. Filter by `source`,
  `apiKeyId`, `objectType`, `objectId`, `result` and dates. Types
  `ApiActivity`, `ApiActivityChange`, `ListApiActivityParams` and
  `ApiActivityResponse`.
## 3.19.0

### Added

- `referrals.stats()` types the revenue share: `ReferralStats.revshare`
  (`ReferralRevshare`: `rate`, `months`, `forever`, `earnedCents`,
  `pendingCents`, `earned`, `pending`) and, on each `ReferredStore`,
  `program`, `revshareStartsAt` and `revshareEndsAt`. Referrals now earn
  50% of our platform fee on every sale, forever: `rate` is `50`, `months`
  and `revshareEndsAt` are `null`.

### Changed

- `Partner.commissionRate` / `PartnerStats.commissionRate` docs: partners
  earn at least 50% of our fee, forever.

## 3.18.0

### Added

- API key scopes: `InsufficientScopeError` (a `403 INSUFFICIENT_SCOPE`
  answer) with `requiredScope` and `grantedScopes`, and the `ApiKeyScope`
  type (`'read' | 'write' | 'money'`). Keys made before scopes keep full
  access.
- Idempotency: every `POST` / `PATCH` sends an `Idempotency-Key` (a fresh
  UUID per call, or the one you pass), so the API runs it once and replays
  the first response to a repeat within 24 hours.
  `pf.withIdempotencyKey(key)` pins the key for an operation you may repeat,
  and `idempotencyKey` in the config sets one for a client.
- Safe retries: network errors, timeouts, `502`, `504` and
  `409 IDEMPOTENCY_KEY_IN_USE` are retried with the same key, up to
  `maxRetries` (default 2; `0` turns retries off). `GET`, `PUT` and
  `DELETE` retry too. `429` and other errors are never retried. Enterprise
  (`ek_`) calls get no automatic key and are not retried.

## 3.17.0

### Added

- `Plan.flowyTokensPerMonth` (`plans.list()`): the Flowy tokens a plan
  includes each calendar month (500 on Free, 3,000 on every paid plan).
  Present while Flowy tokens are on.

## 3.16.0

### Added

- `enterprise.subaccounts.create({ email, name?, sendInvite? })`: create a
  seller in your Enterprise workspace and email them an invite, in your
  brand, to set a password on your seller app. Resolves with the `invited`
  account: its `userId` (`ent|…`, the same once they sign in) and
  `setPasswordUrl`, for sending your own invite with `sendInvite: false`.
  Types `CreateEnterpriseSubAccountParams` and `EnterpriseSubAccountInvite`.

## 3.15.0

### Added

- `credits.findAccount({ clientReferenceId | buyerEmail, productId? })`: one
  buyer's balance by your app's user id (the `clientReferenceId` you passed
  to `checkout.create()`) or their email, `null` when there is none yet.
  Type `FindCreditAccountParams`.
- `credits.listAccounts()` filters `clientReferenceId` and `buyerEmail`.
- `CreditAccount.clientReferenceId`: your user id for the buyer, set by the
  checkout that opened the balance (`null` when it carried none). Credit
  webhook events carry it too, as `account.clientReferenceId`.

## 3.14.1

### Fixed

- `MigrationKind` now includes `'licenses'` (license keys) and
  `'subscriptions'` (paying subscriptions moved from Lemon Squeezy at their
  price and renewal date), matching what the API accepts.

## 3.14.0

### Added

- `enterprise.settings.setFees({ tenantMarkupRate, tenantWithdrawalRate,
  tenantWithdrawalFixedUsd })`: set your own fee per card sale (0 to 0.2) as
  well as your withdrawal fee. Pocketsflow's fees stay fixed by your
  agreement. Type `EnterpriseFeesParams`.

### Deprecated

- `enterprise.settings.setWithdrawalFee()` and `EnterpriseWithdrawalFeeParams`:
  use `setFees()` and `EnterpriseFeesParams`. They still work.

## 3.13.0

### Added

- `enterprise.workspace`: `get()` (`GET /v1/enterprise/workspace`) and
  `overview({ range })` (`GET /v1/enterprise/overview`: KPIs, the previous
  period, a daily series and top sellers).
- `enterprise.customers`: `list({ search, userId, from, to })` and `get(id)`
  (your sellers' buyers, with totals and purchases).
- `enterprise.transactions.get(id)` (tax, buyer country, subscription,
  dispute, the partner payment id) and `exportCsv(params)`.
- `enterprise.withdrawals.get(id)` (the seller's bank and the payout id).
- `enterprise.subaccounts.listPayouts(userId, { limit })`: payout methods and
  recent payouts, live from the payouts provider.
- `enterprise.earnings.exportCsv(params)`.
- `enterprise.settings`: `getBrand()` / `setBrand()`, `getSeo()` /
  `setSeo()`, `getFeatures()` / `setFeatures()`, `getFees()`,
  `setWithdrawalFee({ tenantWithdrawalRate, tenantWithdrawalFixedUsd })`
  (your own fee on each withdrawal, on top of Pocketsflow's), `getDomains()`
  and `getSignIn()`.
- `enterprise.webhooks`: `list()`, `create()`, `get()`, `update()`,
  `delete()`, `test()`, `rotateSecret()`, `listDeliveries()` and
  `redeliver()`. Events: `subaccount.created`, `sale.paid`, `sale.refunded`,
  `withdrawal.requested`, `withdrawal.paid`, `withdrawal.failed`,
  `withdrawal.rejected`. Verify deliveries with `verifyWebhookSignature`.
- `enterprise.audit.list()`: your audit log.
- `enterprise.mcp.send(message)`: one JSON-RPC message to the Enterprise MCP
  server (`/v1/enterprise/mcp`).
- `EnterpriseWithdrawal.pocketsflowFeeUsd`, `tenantFeeUsd` and
  `feeCollected`; `EnterpriseEarning.kind` can be `withdrawal_fee`.

### Changed

- The README and the type and method comments say "business",
  not "store", as the dashboard and API now do. No field, method or value
  changed.

## 3.12.0

### Added

- `enterprise.subaccounts.setWithdrawalApproval(userId, mode)` (`PUT
  /v1/enterprise/subaccounts/{userId}/withdrawal-approval`): `default`
  follows your workspace setting, `required` makes every withdrawal of this
  seller wait for your approval, `auto` sends them straight away.
- `EnterpriseSubAccount.withdrawalApproval`, `approvalRequired`,
  `partnerAccountId` and `partnerSandboxAccountId`.
- `enterprise.settings`: `getPayouts()` / `setPayouts({ approvalRequired })`
  (`/v1/enterprise/settings/payouts`, the default for every seller) and
  `getDesign()` / `setDesign({ layout })` (`/v1/enterprise/settings/design`:
  `checkout_first` lands sellers in Payments, `bank_first` in Banking).
- `enterprise.partner.request(method, path, { mode, query, body })` and
  `enterprise.partner.get(path, query)` (`/v1/enterprise/partner/{mode}/{path}`):
  the payments partner's API for your own sub-accounts. Pocketsflow adds its
  credentials; only listed routes exist, lists need `company_id` set to one of
  your sub-account ids (payouts: `account_id`), and anything that isn't
  yours answers `404`.

## 3.11.0

### Added

- `Product.priceCurrency` and `ProductFields.priceCurrency`: price one product
  in another currency than your account's (uppercase ISO, e.g. `EUR` on a USD
  store). It is charged and paid out in that currency, with no conversion to
  the buyer's local currency, and its checkout shows no order bumps. Send
  `null`, `''` or your account currency to follow your account currency
  again. An unsupported code is a `400`.
- `Product.paymentLink` and `ProductFields.paymentLink`: a payment link, a
  product with nothing to deliver (the buyer pays the amount and gets a
  receipt). Pair it with `hasProductPage: 'no'` so the link opens the
  checkout.

## 3.10.0

### Added

- `enterprise`, a new namespace for Pocketsflow Enterprise (`/v1/enterprise`),
  used with an enterprise API key: `new Pocketsflow({ apiKey: 'ek_live_...' })`.
  Every call only sees your own white-label workspace.
  - `enterprise.subaccounts.list({ search?, filter?, page?, pageSize? })`
    (`GET /v1/enterprise/subaccounts`; `filter` is `all`, `selling`,
    `paused`, `held` or `unverified`).
  - `enterprise.subaccounts.get(userId)` (`GET
    /v1/enterprise/subaccounts/{userId}`): profile, stats, payout account
    (or `{ error }`), the last 10 sales and withdrawal requests.
  - `enterprise.subaccounts.listProducts(userId, { page?, pageSize? })` (`GET
    /v1/enterprise/subaccounts/{userId}/products`).
  - `enterprise.subaccounts.getBalance(userId)` (`GET
    /v1/enterprise/subaccounts/{userId}/balance`): available and pending per
    currency, read live from the payouts provider.
  - `enterprise.subaccounts.pause(userId, { reason? })`, `.unpause()`,
    `.holdPayouts()` and `.releasePayouts()` (`POST
    /v1/enterprise/subaccounts/{userId}/pause` | `unpause` | `hold-payouts` |
    `release-payouts`): resolve with the updated sub-account. `unpause`
    throws a `409` `platform_hold` when the platform holds the account.
  - `enterprise.transactions.list({ search?, status?, userId?, from?, to?,
    page?, pageSize? })` (`GET /v1/enterprise/transactions`).
  - `enterprise.withdrawals.list({ status?, userId?, page?, pageSize? })`
    (`GET /v1/enterprise/withdrawals`), `enterprise.withdrawals.approve(id)`
    (`POST /v1/enterprise/withdrawals/{id}/approve`: pays out at most once,
    safe to repeat) and `enterprise.withdrawals.reject(id, { reason? })`
    (`POST /v1/enterprise/withdrawals/{id}/reject`).
  - `enterprise.earnings.list({ from?, to?, page?, pageSize? })` (`GET
    /v1/enterprise/earnings`): totals (accrued, settled, unsettled), a page
    of earning lines and your settlements.
- New types: `EnterprisePage`, `EnterprisePageParams`,
  `EnterpriseVerification`, `EnterpriseSubAccountFilter`,
  `ListEnterpriseSubAccountsParams`, `EnterpriseSubAccount`,
  `EnterprisePayoutsStatus`, `EnterpriseBalance`, `EnterprisePayoutMethod`,
  `EnterpriseRecentPayout`, `EnterprisePartnerAccount`,
  `EnterprisePartnerError`, `EnterpriseSubAccountBalance`,
  `EnterpriseSubAccountDetail`, `EnterpriseProduct`,
  `EnterpriseActionParams`, `EnterpriseTransaction`,
  `EnterpriseTransactionStatusFilter`, `ListEnterpriseTransactionsParams`,
  `EnterpriseWithdrawalStatus`, `EnterpriseWithdrawal`,
  `ListEnterpriseWithdrawalsParams`, `RejectEnterpriseWithdrawalParams`,
  `EnterpriseEarning`, `EnterpriseSettlement`, `EnterpriseEarnings`,
  `ListEnterpriseEarningsParams`.

### Changed

- `test/fixtures/public-api.json` refreshed from the production spec (369
  operations, the 13 Enterprise operations added); every one has an SDK
  method.

## 3.9.0

### Added

- `variantId` on `CreateCheckoutParams` (`checkout.create()`, `POST
  /checkout/sessions`): open the checkout on one of a product's variants.
  Optional; leave it out for a product without variants. The API answers
  `404` `VARIANT_NOT_FOUND` when the variant isn't that product's, and `400`
  on a subscription offer.

### Changed

- `creatorServices.createDisputeHelp()` (`POST /creator-services/dispute-help`)
  works on every plan, Free included: the API no longer answers `403
  FEATURE_LOCKED` below Pro. On plans with priority support (Pro and above)
  the request is answered first (`priority: true`). Docs only: no signature
  change.

## 3.8.0

### Added

- `subscribers.upgradeQuote(id, subscriptionId)` (`GET
  /subscriptions/{id}/upgrade-quote`): what moving a subscriber to another
  subscription offer would charge now, the new price minus `credit` for the
  unused part of the current period. Charges nothing.
- `subscribers.upgrade(id, { subscriptionId, idempotencyKey })` (`POST
  /subscriptions/{id}/upgrade`): move a subscriber to another offer now,
  charging the prorated amount on their saved card with no checkout page.
  `idempotencyKey` is also sent as the `Idempotency-Key` header, so a retry
  never charges twice. Resolves with `status` `succeeded` or `processing`; a
  decline throws a `402` `PocketsflowError`.
- `credits`, a new resource for prepaid balances on `credits` products:
  `credits.listAccounts({ productId?, status? })` (`GET /credits/accounts`),
  `credits.getAccount(id)` (`GET /credits/accounts/{id}`),
  `credits.deduct({ accountId, amountCents, reason? })` (`POST
  /credits/deduct`: record usage; emptying the balance runs one auto-refill
  when the buyer opted in, returned as `refill`) and `credits.topUp(id, {
  amountCents, idempotencyKey, reason? })` (`POST
  /credits/accounts/{id}/charge`: charge the buyer's saved card for a top-up,
  $0.50 to $10,000, `idempotencyKey` also sent as the `Idempotency-Key`
  header).
- `migrations.publishReview(id)` (`GET /migrations/{id}/publish`) and
  `migrations.publish(id, productIds)` (`POST /migrations/{id}/publish`,
  1-200 ids): review every product an import created (`published`, `ready`
  or `needs_fix` with its `issues`) and publish them, one result per product
  (`published`, `already_published`, `needs_fix` or `error` with a `code`).
- `maxRedemptions` (1-1,000,000, `null` = unlimited) on `Discount`,
  `CreateDiscountParams` and `UpdateDiscountParams`: cap how many checkouts
  can use a regular code (`1` makes a one-use code). Not allowed with
  `uniquePerRecipient: true` or on a discount that targets a subscription
  offer. `discounts.get()` now also returns `used`.
- Webhook events `subscription.upgraded`, `subscription.upgrade_failed`,
  `credit.top_up.succeeded` and `credit.top_up.failed` in `WEBHOOK_EVENTS`.
- New types: `SubscriptionUpgradeQuote`, `UpgradeSubscriptionParams`,
  `SubscriptionUpgradeStatus`, `SubscriptionUpgrade`, `CreditAccountStatus`,
  `CreditAccount`, `ListCreditAccountsParams`, `DeductCreditsParams`,
  `CreditRefillAttempt`, `DeductCreditsResult`, `ChargeCreditTopUpParams`,
  `CreditTopUpStatus`, `CreditTopUpResult`, `MigrationProductState`,
  `MigrationPublishIssue`, `MigrationPublishReviewRow`,
  `MigrationPublishReview`, `MigrationPublishRowStatus`,
  `MigrationPublishErrorCode`, `MigrationPublishRowResult`,
  `MigrationPublishResult`.

### Changed

- `discounts.apply()` documents the redemption-cap answers: a used-up code
  throws `410` with `code` `DISCOUNT_USED_UP`, and `409` `DISCOUNT_IN_USE`
  means its last uses are held by other open checkouts (pass the checkout's
  own `reservation` so its hold doesn't count), next to the one-time code
  errors.
- Unique coupons (`uniquePerRecipient`, `discounts.createUniqueCodes()`) and
  "Buy more, save more" (`tieredDiscounts`) are on every plan, so they no
  longer throw `FeatureLockedError`; docs updated. Bundles stay on Growth.
- Migrations are on every plan, including Free (docs said Volume).
- `test/fixtures/public-api.json` refreshed from the production spec (356
  operations, 50 webhook events).

## 3.7.0

### Added

- `licenses.import(keys)` (`POST /licenses/import`): import license keys you
  sold on another platform, up to 1,000 per call, so your buyers keep the
  keys they have. Each key keeps its exact text (any format), its activation
  limit (`null` = unlimited; omitted = the product's current limit) and the
  devices it is already activated on (`activations`), and is created in the
  API key's mode. Every row gets its own result: `created`, `exists` (already
  imported on the same product, left as it is, so a re-run is safe) or
  `error` with the reason. New types: `ImportLicenseKeyParams`,
  `ImportLicenseKeyResult`, `ImportLicenseKeysResponse`.
- `LicenseKey.source` (`sale` | `import`), `LicenseKey.importedOrderId` and
  `LicenseKey.customerId`. `LicenseKey.orderId` is `null` for an imported key.

### Changed

- The public license endpoints match an imported key by its exact text first,
  then the forgiving form (case, spaces, dashes) for keys issued by
  Pocketsflow. Doc comments updated.

## 3.6.0

### Added

- `penny.decide(params)` (`POST /v1/penny/decide`): ask Pocketsflow Penny 1,
  the decision model, one typed question about a situation (`choice`,
  `yes_no` or `score`) and get the answer with a calibrated `confidence`,
  per-answer `probs`, `auto` (safe to act without a person) and `usage`.
  `options` (2-8) is required for `choice` and not allowed otherwise. 1,000
  free decisions per account per calendar month (UTC), then prepaid credits;
  a `402` `penny_credits_exhausted` throws a `PocketsflowError` whose
  `body.buy_url` links to more credits. API keys only.
- `penny.usage()` (`GET /v1/penny/usage`): free decisions used and left this
  month, credits left and a checkout link for more.
- New types: `PennyDecisionType`, `PennyChoiceParams`, `PennyYesNoParams`,
  `PennyScoreParams`, `PennyDecideParams`, `PennyUsageSummary`,
  `PennyDecision`, `PennyUsage`.

## 3.5.0

### Added

- `payouts` (read only): `payouts.status()` (`GET /payouts/status`: whether
  payouts are active, and if not why and what to do, with `actionUrl`),
  `payouts.balance()` (`GET /payouts/balances`), `payouts.list({ status?,
  limit? })` (`GET /payouts`) and `payouts.get(id)` (`GET /payouts/{id}`).
  Withdrawing money stays in the dashboard. New types: `Payout`,
  `PayoutStatusValue`, `PayoutStatus`, `PayoutAccountState`, `PayoutBalance`,
  `PayoutBalancePot`, `ListPayoutsParams`, `PayoutsResponse`.
- `orders.list({ status?, search? })`: filter by `paid`, `refunded`,
  `disputed` or `failed` (declined payments) and search by buyer email, like
  the dashboard's Orders page. Every order now carries `status`
  (`OrderStatus`).
- `orders.paymentDetails(id)` (`GET /orders/{id}/payment-details`) and
  `orders.journey(id)` (`GET /orders/{id}/journey`). New types:
  `OrderPaymentDetails`, `OrderPaymentFee`, `OrderJourney`.
- Webhook events `payout.created` and `payout.updated` in `WEBHOOK_EVENTS`.

## 3.4.0

### Added

- `users.updateSellingProfile({ sellingPath?, sellingPathOther?, sellingSetup? })`
  (`PUT /users/selling-profile`): record what the creator sells
  (`digital`, `membership`, `software` or `other`) and where buyers pay
  (`pages`: Pocketsflow creator and product pages; `code`: their own site or
  app). `null` clears an answer. New types: `SellingPath`, `SellingSetup`,
  `SellingProfile`, `UpdateSellingProfileParams`.
- `User.sellingPath`, `User.sellingPathOther` and `User.sellingSetup` on
  `users.me()`: the creator's onboarding answers (`null` when skipped).

## 3.3.0

### Added

- `pageTheme` and `checkoutTheme` (`"light" | "dark" | "system"`) on
  subscription offer create params: how the product page and checkout look
  to buyers when they use no template. `system` follows the buyer's device;
  the default is `light`. New type: `BuyerThemeMode`.

## 3.2.0

### Added

- `search.query(q, { types?, limit? })`: global search (⌘K) across orders,
  customers, products, subscribers and discounts, grouped by type
  (`GET /search`, every plan, 120 searches per minute per account). `types`
  is sent comma-separated; `limit` is hits per type (1-20, default 5). New
  types: `SearchType`, `SearchParams`, `SearchHit`, `SearchGroup` and
  `SearchResponse` (also exported as `SearchResults`). A `400` (missing `q`,
  unknown type), `404` or `429` throws a `PocketsflowError` with that
  `status`.
- The rest of the upgrade playbook (Phases 2-5) shipped earlier in this
  release; see the git history.
