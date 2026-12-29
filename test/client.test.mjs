// Request routing of the resource methods, with fetch stubbed (no network).
import { test, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { Pocketsflow } from '../dist/index.mjs';

const realFetch = globalThis.fetch;
let calls;
let nextBody;

beforeEach(() => {
  calls = [];
  nextBody = {};
  globalThis.fetch = async (url, init) => {
    calls.push({ url: new URL(url), method: init.method, body: init.body, headers: init.headers });
    return new Response(JSON.stringify(nextBody), { status: 200 });
  };
});

afterEach(() => {
  globalThis.fetch = realFetch;
});

const pf = () => new Pocketsflow({ apiKey: 'pk_test_123', baseUrl: 'https://api.example.test' });
const only = () => {
  assert.equal(calls.length, 1);
  return calls[0];
};

test('webhooks.update uses PATCH /webhooks/{id} and unwraps { webhook }', async () => {
  nextBody = { webhook: { _id: 'wh_1', url: 'https://x.test/hook', active: false } };
  const webhook = await pf().webhooks.update('wh_1', { active: false });
  const call = only();
  assert.equal(call.method, 'PATCH');
  assert.equal(call.url.pathname, '/webhooks/wh_1');
  assert.deepEqual(JSON.parse(call.body), { active: false });
  assert.equal(call.headers.Authorization, 'Bearer pk_test_123');
  assert.equal(webhook._id, 'wh_1');
  assert.equal(webhook.active, false);
});

test('webhooks.list / get unwrap the API envelopes', async () => {
  nextBody = { webhooks: [{ _id: 'a' }, { _id: 'b' }] };
  const list = await pf().webhooks.list();
  assert.deepEqual(list.map((w) => w._id), ['a', 'b']);

  nextBody = { webhook: { _id: 'a', secret: 's' } };
  const one = await pf().webhooks.get('a');
  assert.equal(one.secret, 's');
  assert.equal(calls[1].method, 'GET');
  assert.equal(calls[1].url.pathname, '/webhooks/a');
});

test('webhooks.rotateSecret -> POST /webhooks/{id}/rotate-secret', async () => {
  nextBody = { id: 'wh_1', secret: 'new' };
  const res = await pf().webhooks.rotateSecret('wh_1');
  assert.equal(only().method, 'POST');
  assert.equal(only().url.pathname, '/webhooks/wh_1/rotate-secret');
  assert.equal(res.secret, 'new');
});

test('webhooks.test -> POST /webhooks/{id}/test', async () => {
  nextBody = { message: 'Test webhook sent', delivered: true, deliveryId: 'd1' };
  const res = await pf().webhooks.test('wh_1');
  assert.equal(only().method, 'POST');
  assert.equal(only().url.pathname, '/webhooks/wh_1/test');
  assert.equal(res.delivered, true);
});

test('webhooks.deliveries.list -> GET /delivered-webhooks with query params', async () => {
  nextBody = { deliveredWebhooks: [], pagination: { currentPage: 2 } };
  await pf().webhooks.deliveries.list({ page: 2, pageSize: 100, webhookId: 'wh_1', event: 'order.completed' });
  const call = only();
  assert.equal(call.method, 'GET');
  assert.equal(call.url.pathname, '/delivered-webhooks');
  assert.deepEqual(Object.fromEntries(call.url.searchParams), {
    page: '2',
    pageSize: '100',
    webhookId: 'wh_1',
    event: 'order.completed',
  });
});

test('webhooks.deliveries.get / redeliver', async () => {
  nextBody = { deliveredWebhook: { _id: 'd1', eventId: 'evt_1' } };
  const delivery = await pf().webhooks.deliveries.get('d1');
  assert.equal(delivery.eventId, 'evt_1');
  assert.equal(calls[0].url.pathname, '/delivered-webhooks/d1');

  nextBody = { message: 'Webhook redelivered', delivered: true };
  await pf().webhooks.deliveries.redeliver('d1');
  assert.equal(calls[1].method, 'POST');
  assert.equal(calls[1].url.pathname, '/delivered-webhooks/d1/redeliver');
});

test('payments.list / get', async () => {
  await pf().payments.list({ type: 'subscription', pageSize: 50 });
  assert.equal(calls[0].method, 'GET');
  assert.equal(calls[0].url.pathname, '/payments');
  assert.equal(calls[0].url.searchParams.get('type'), 'subscription');

  await pf().payments.get('p1', { live: true });
  assert.equal(calls[1].url.pathname, '/payments/p1');
  assert.equal(calls[1].url.searchParams.get('live'), 'true');
});

test('subscribers.list / get / cancel / pause / resume', async () => {
  const client = pf();
  await client.subscribers.list({ status: 'active', subscriptionId: 's1' });
  await client.subscribers.get('sub1');
  await client.subscribers.cancel('mem_1');
  await client.subscribers.pause('mem_1');
  await client.subscribers.resume('mem_1');
  assert.deepEqual(
    calls.map((c) => `${c.method} ${c.url.pathname}`),
    [
      'GET /subscriptions/subscribers',
      'GET /subscriptions/subscribers/sub1',
      'POST /subscriptions/mem_1/cancel',
      'POST /subscriptions/mem_1/pause',
      'POST /subscriptions/mem_1/resume',
    ]
  );
  assert.equal(calls[0].url.searchParams.get('status'), 'active');
});

test('legacy subscriptions.cancel / refund keep their routes', async () => {
  const client = pf();
  await client.subscriptions.cancel('sub_123');
  await client.subscriptions.refund('sub_123');
  assert.deepEqual(
    calls.map((c) => `${c.method} ${c.url.pathname}`),
    ['POST /orders/subscriptions/cancel/sub_123', 'POST /orders/subscriptions/refund/sub_123']
  );
});

test('ids are encoded as a single path segment', async () => {
  await pf().webhooks.update('../users/me', { active: true });
  assert.equal(only().url.pathname, '/webhooks/..%2Fusers%2Fme');
});

test('no method calls a route removed from the public API', async () => {
  const removed = [/^\/webhooks\/send$/, /^\/test-sdk/, /^\/sales\/update-sale-by-id/];
  const client = pf();
  const id = 'x';
  const calls_ = [
    () => client.webhooks.list(),
    () => client.webhooks.get(id),
    () => client.webhooks.create({ url: 'https://x.test', events: ['order.completed'] }),
    () => client.webhooks.update(id, {}),
    () => client.webhooks.delete(id),
    () => client.webhooks.test(id),
    () => client.webhooks.rotateSecret(id),
    () => client.webhooks.deliveries.list(),
    () => client.webhooks.deliveries.get(id),
    () => client.webhooks.deliveries.redeliver(id),
  ];
  for (const call of calls_) await call();
  for (const c of calls) {
    for (const pattern of removed) assert.doesNotMatch(c.url.pathname, pattern);
    assert.notEqual(c.method, 'PUT');
  }
});

test('images.upload sends multipart field `image` without a JSON content type', async () => {
  nextBody = { imageUrl: 'https://cdn.example.test/image.png' };
  const png = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  const res = await pf().images.upload(png, { filename: 'cover.png', contentType: 'image/png' });
  const call = only();
  assert.equal(call.method, 'POST');
  assert.equal(call.url.pathname, '/images');
  assert.equal(call.headers.Authorization, 'Bearer pk_test_123');
  assert.equal(call.headers['Content-Type'], undefined);
  assert.ok(call.body instanceof FormData);
  const file = call.body.get('image');
  assert.equal(file.name, 'cover.png');
  assert.equal(file.type, 'image/png');
  assert.deepEqual(Buffer.from(await file.arrayBuffer()), png);
  assert.equal(res.imageUrl, 'https://cdn.example.test/image.png');
});

test('images.upload accepts a Blob as is', async () => {
  const blob = new Blob([new Uint8Array([1, 2, 3])], { type: 'image/webp' });
  await pf().images.upload(blob);
  const file = only().body.get('image');
  assert.equal(file.type, 'image/webp');
  assert.equal(file.name, 'image');
});

test('JSON requests keep the JSON content type', async () => {
  await pf().refunds.update('r1', { period: 30, periodType: 'days' });
  const call = only();
  assert.equal(call.method, 'POST');
  assert.equal(call.url.pathname, '/refunds/r1');
  assert.equal(call.headers['Content-Type'], 'application/json');
  assert.deepEqual(JSON.parse(call.body), { period: 30, periodType: 'days' });
});

test('discounts.apply encodes the code and checkProduct resolves to a boolean', async () => {
  nextBody = { _id: 'd1', code: 'SAVE 10' };
  const discount = await pf().discounts.apply('SAVE 10', 'p/1');
  assert.equal(calls[0].url.pathname, '/discounts/apply/SAVE%2010/p%2F1');
  assert.equal(discount._id, 'd1');

  nextBody = false;
  const has = await pf().discounts.checkProduct('p1');
  assert.equal(calls[1].url.pathname, '/discounts/check-product/p1');
  assert.equal(has, false);
});

test('creatorPage methods', async () => {
  const client = pf();
  await client.creatorPage.get();
  await client.creatorPage.create({ username: 'jane', creatorBio: 'Hi' });
  await client.creatorPage.update({ creatorBio: 'Hello' });
  await client.creatorPage.updateUsername('jane_doe');
  await client.creatorPage.checkUsername('jane_doe');
  await client.creatorPage.delete();
  assert.deepEqual(
    calls.map((c) => `${c.method} ${c.url.pathname}`),
    [
      'GET /creator-pages',
      'POST /creator-pages',
      'PUT /creator-pages',
      'PATCH /creator-pages/username',
      'GET /creator-pages/check-username/jane_doe',
      'DELETE /creator-pages',
    ]
  );
  assert.deepEqual(JSON.parse(calls[3].body), { username: 'jane_doe' });
});

test('newsletters.posts and newsletters.send', async () => {
  const client = pf();
  await client.newsletters.posts.list({ status: 'draft' });
  await client.newsletters.posts.create({ name: 'Launch', productIds: ['p1'] });
  await client.newsletters.posts.send('post1');
  await client.newsletters.send({ to: ['a@b.test', 'c@d.test'], subject: 'Hi', text: 'Hello' });
  await client.newsletters.subscribers.delete('s1');
  assert.deepEqual(
    calls.map((c) => `${c.method} ${c.url.pathname}`),
    [
      'GET /newsletters/posts',
      'POST /newsletters/posts',
      'POST /newsletters/posts/post1/send',
      'POST /newsletters/send',
      'DELETE /newsletters/subscribers/s1',
    ]
  );
  assert.equal(calls[0].url.searchParams.get('status'), 'draft');
  assert.deepEqual(JSON.parse(calls[3].body).to, ['a@b.test', 'c@d.test']);
});

test('partners list methods send page / limit', async () => {
  const client = pf();
  await client.partners.listReferrals({ page: 2, limit: 50 });
  await client.partners.listReferralSales({ limit: 10 });
  await client.partners.registerReferral('REF123');
  assert.equal(calls[0].url.pathname, '/partners/referrals');
  assert.deepEqual(Object.fromEntries(calls[0].url.searchParams), { page: '2', limit: '50' });
  assert.equal(calls[1].url.pathname, '/partners/referrals/sales');
  assert.deepEqual(JSON.parse(calls[2].body), { referralCode: 'REF123' });
});

test('checkout.create sends clientReferenceId and lockEmail', async () => {
  nextBody = { id: 'cs_1', url: 'https://checkout.example.test/cs_1' };
  const session = await pf().checkout.create({
    productId: 'p1',
    customerEmail: 'a@b.test',
    lockEmail: true,
    clientReferenceId: 'ref-1',
  });
  const call = only();
  assert.equal(call.url.pathname, '/checkout/sessions');
  assert.deepEqual(JSON.parse(call.body), {
    productId: 'p1',
    customerEmail: 'a@b.test',
    lockEmail: true,
    clientReferenceId: 'ref-1',
  });
  assert.equal(session.url, 'https://checkout.example.test/cs_1');
});

test('checkout.create sends variantId only when given', async () => {
  nextBody = { id: 'cs_2', url: 'https://checkout.example.test/cs_2' };
  await pf().checkout.create({ productId: 'p1', variantId: 'v1' });
  assert.deepEqual(JSON.parse(only().body), { productId: 'p1', variantId: 'v1' });
});

test('checkout.create sends the amount as given, in currency units', async () => {
  nextBody = { id: 'cs_3', url: 'https://checkout.example.test/cs_3' };
  await pf().checkout.create({ productId: 'p1', amount: 37.5 });
  assert.deepEqual(JSON.parse(only().body), { productId: 'p1', amount: 37.5 });
});

test('subscriptionOffers.delete -> DELETE /subscriptions/{id}', async () => {
  nextBody = { message: 'Subscription deleted', id: 'o1' };
  const res = await pf().subscriptionOffers.delete('o1');
  assert.equal(only().method, 'DELETE');
  assert.equal(only().url.pathname, '/subscriptions/o1');
  assert.equal(res.id, 'o1');
});

test('penny.decide -> POST /v1/penny/decide with the question as the body', async () => {
  nextBody = {
    model: 'pocketsflow-penny-1',
    type: 'choice',
    choice: 'Refund in full',
    index: 0,
    confidence: 0.8398,
    probs: [0.8398, 0.1231, 0.0371],
    auto: true,
    usage: { free_remaining: 958, credits_remaining: 0 },
  };
  const params = {
    state: { order_id: 'ord_123', reason: 'Never received the file' },
    question: 'What should we do with this refund request?',
    type: 'choice',
    options: ['Refund in full', 'Offer store credit', 'Decline politely'],
  };
  const decision = await pf().penny.decide(params);
  const call = only();
  assert.equal(call.method, 'POST');
  assert.equal(call.url.pathname, '/v1/penny/decide');
  assert.deepEqual(JSON.parse(call.body), params);
  assert.equal(decision.choice, 'Refund in full');
  assert.equal(decision.usage.free_remaining, 958);
});

test('penny.usage -> GET /v1/penny/usage', async () => {
  nextBody = { free_limit: 1000, free_used: 42, free_remaining: 958, credits_remaining: 0, buy_url: null };
  const usage = await pf().penny.usage();
  assert.equal(only().method, 'GET');
  assert.equal(only().url.pathname, '/v1/penny/usage');
  assert.equal(usage.free_remaining, 958);
});

test('penny.decide 402 throws with buy_url on the error body', async () => {
  globalThis.fetch = async () =>
    new Response(
      JSON.stringify({
        error: 'penny_credits_exhausted',
        message: 'You have used your 1,000 free Penny decisions this month and have no credits left.',
        buy_url: 'https://buy.example.test/c',
      }),
      { status: 402 }
    );
  await assert.rejects(
    pf().penny.decide({ state: 'x', question: 'Ok?', type: 'yes_no' }),
    (err) => {
      assert.equal(err.name, 'PocketsflowError');
      assert.equal(err.status, 402);
      assert.equal(err.body.error, 'penny_credits_exhausted');
      assert.equal(err.body.buy_url, 'https://buy.example.test/c');
      return true;
    }
  );
});

test('orders.list sends status (array joined) and search on the query', async () => {
  nextBody = { orders: [], pagination: {} };
  await pf().orders.list({ status: ['refunded', 'disputed'], search: 'jane@', page: 2 });
  const call = only();
  assert.equal(call.method, 'GET');
  assert.equal(call.url.pathname, '/orders');
  assert.equal(call.url.searchParams.get('status'), 'refunded,disputed');
  assert.equal(call.url.searchParams.get('search'), 'jane@');
  assert.equal(call.url.searchParams.get('page'), '2');
});

test('payouts are read only: status, balance, list and get are GETs', async () => {
  const client = pf();
  nextBody = { state: 'active', payoutsEnabled: true };
  const status = await client.payouts.status();
  assert.equal(status.state, 'active');
  nextBody = { data: [{ id: 'wd_1', status: 'completed' }], hasMore: false };
  const list = await client.payouts.list({ status: 'completed', limit: 5 });
  assert.equal(list.data[0].id, 'wd_1');
  await client.payouts.balance();
  await client.payouts.get('wd 1');
  assert.deepEqual(
    calls.map((c) => `${c.method} ${c.url.pathname}${c.url.search}`),
    [
      'GET /payouts/status',
      'GET /payouts?status=completed&limit=5',
      'GET /payouts/balances',
      'GET /payouts/wd%201',
    ]
  );
});

test('subscribers.upgradeQuote -> GET /subscriptions/{id}/upgrade-quote and unwraps { quote }', async () => {
  nextBody = { quote: { chargeAmount: 13.55, credit: 6.45, newPrice: 20 } };
  const quote = await pf().subscribers.upgradeQuote('mem_1', 'offer_2');
  const call = only();
  assert.equal(call.method, 'GET');
  assert.equal(call.url.pathname, '/subscriptions/mem_1/upgrade-quote');
  assert.equal(call.url.searchParams.get('subscriptionId'), 'offer_2');
  assert.equal(call.body, undefined);
  assert.equal(quote.chargeAmount, 13.55);
});

test('subscribers.upgrade -> POST /subscriptions/{id}/upgrade with the key as header and body', async () => {
  nextBody = { upgrade: { upgradeId: 'up_1', status: 'processing', paymentId: 'pay_1' } };
  const upgrade = await pf().subscribers.upgrade('mem 1', {
    subscriptionId: 'offer_2',
    idempotencyKey: 'upgrade-7f3c2a',
  });
  const call = only();
  assert.equal(call.method, 'POST');
  assert.equal(call.url.pathname, '/subscriptions/mem%201/upgrade');
  assert.deepEqual(JSON.parse(call.body), { subscriptionId: 'offer_2', idempotencyKey: 'upgrade-7f3c2a' });
  assert.equal(call.headers['Idempotency-Key'], 'upgrade-7f3c2a');
  assert.equal(upgrade.status, 'processing');
});

test('credits.listAccounts / getAccount send filters and unwrap { accounts } / { account }', async () => {
  const client = pf();
  nextBody = { accounts: [{ id: 'ca_1', balanceCents: 500 }] };
  const accounts = await client.credits.listAccounts({ productId: 'prod_1', status: 'paused' });
  assert.equal(accounts[0].id, 'ca_1');
  nextBody = { account: { id: 'ca_1', balanceCents: 500 } };
  const account = await client.credits.getAccount('ca_1');
  assert.equal(account.balanceCents, 500);
  assert.deepEqual(
    calls.map((c) => `${c.method} ${c.url.pathname}${c.url.search}`),
    ['GET /credits/accounts?productId=prod_1&status=paused', 'GET /credits/accounts/ca_1']
  );
});

test('credits.findAccount looks a balance up by your user id or email, null when none', async () => {
  const client = pf();
  nextBody = { accounts: [{ id: 'ca_1', balanceCents: 500, clientReferenceId: 'user_42' }] };
  const byRef = await client.credits.findAccount({ clientReferenceId: 'user_42', productId: 'prod_1' });
  assert.equal(byRef.id, 'ca_1');
  assert.equal(byRef.clientReferenceId, 'user_42');
  nextBody = { accounts: [] };
  const none = await client.credits.findAccount({ buyerEmail: 'Jane@Example.com' });
  assert.equal(none, null);
  assert.deepEqual(
    calls.map((c) => `${c.method} ${c.url.pathname}${c.url.search}`),
    [
      'GET /credits/accounts?clientReferenceId=user_42&productId=prod_1',
      'GET /credits/accounts?buyerEmail=Jane%40Example.com',
    ]
  );
});

test('credits.deduct -> POST /credits/deduct with the usage as the body', async () => {
  nextBody = { account: { id: 'ca_1', balanceCents: 0 }, refill: { attempted: true, success: true, balanceCents: 2000 } };
  const res = await pf().credits.deduct({ accountId: 'ca_1', amountCents: 250, reason: 'Image generation' });
  const call = only();
  assert.equal(call.method, 'POST');
  assert.equal(call.url.pathname, '/credits/deduct');
  assert.deepEqual(JSON.parse(call.body), { accountId: 'ca_1', amountCents: 250, reason: 'Image generation' });
  assert.equal(res.refill.balanceCents, 2000);
});

test('credits.topUp -> POST /credits/accounts/{id}/charge with the key as header and body', async () => {
  nextBody = { charge: { status: 'succeeded', paymentId: 'pay_1', amountCents: 2000 }, account: { id: 'ca_1' } };
  const res = await pf().credits.topUp('ca_1', { amountCents: 2000, idempotencyKey: 'topup-42' });
  const call = only();
  assert.equal(call.method, 'POST');
  assert.equal(call.url.pathname, '/credits/accounts/ca_1/charge');
  assert.deepEqual(JSON.parse(call.body), { amountCents: 2000, idempotencyKey: 'topup-42' });
  assert.equal(call.headers['Idempotency-Key'], 'topup-42');
  assert.equal(res.charge.status, 'succeeded');
});

test('credits.setAutoRefill -> PATCH /credits/accounts/{id}/auto-refill and unwraps { account }', async () => {
  nextBody = {
    account: { id: 'ca_1', refillThresholdCents: 500, autoRefill: { enabled: true, topOffCents: 2000, thresholdCents: 500 } },
  };
  const account = await pf().credits.setAutoRefill('ca_1', { thresholdCents: 500, topOffCents: 2000 });
  const call = only();
  assert.equal(call.method, 'PATCH');
  assert.equal(call.url.pathname, '/credits/accounts/ca_1/auto-refill');
  assert.deepEqual(JSON.parse(call.body), { thresholdCents: 500, topOffCents: 2000 });
  assert.equal(account.autoRefill.thresholdCents, 500);
});

test('licenses.import -> POST /licenses/import with the rows under keys', async () => {
  nextBody = { created: 1, exists: 0, errors: 0, results: [{ index: 0, status: 'created', id: 'lk_1' }] };
  const rows = [
    {
      licenseKey: 'OLD-KEY-1234',
      productId: 'prod_1',
      customerEmail: 'a@b.test',
      activationLimit: null,
      activations: [{ instanceId: 'ins_1', instanceName: 'MacBook' }],
    },
  ];
  const res = await pf().licenses.import(rows);
  const call = only();
  assert.equal(call.method, 'POST');
  assert.equal(call.url.pathname, '/licenses/import');
  assert.deepEqual(JSON.parse(call.body), { keys: rows });
  assert.equal(res.results[0].status, 'created');
});

test('migrations.publishReview / publish -> GET and POST /migrations/{id}/publish', async () => {
  const client = pf();
  nextBody = { jobId: 'job_1', counts: { total: 2, published: 0, ready: 1, needsFix: 1 }, rows: [] };
  const review = await client.migrations.publishReview('job_1');
  assert.equal(review.counts.ready, 1);
  nextBody = {
    results: [{ productId: 'p_1', status: 'published' }],
    counts: { published: 1, alreadyPublished: 0, needsFix: 0, errors: 0 },
  };
  const res = await client.migrations.publish('job_1', ['p_1', 'p_2']);
  assert.equal(res.counts.published, 1);
  assert.deepEqual(
    calls.map((c) => `${c.method} ${c.url.pathname}`),
    ['GET /migrations/job_1/publish', 'POST /migrations/job_1/publish']
  );
  assert.equal(calls[0].body, undefined);
  assert.deepEqual(JSON.parse(calls[1].body), { productIds: ['p_1', 'p_2'] });
});

test('discounts.create / update send maxRedemptions (null clears the cap)', async () => {
  const client = pf();
  await client.discounts.create({ name: 'Press', code: 'PRESS', value: 100, mainProductIds: ['p_1'], maxRedemptions: 1 });
  await client.discounts.update('d_1', { maxRedemptions: null });
  assert.deepEqual(
    calls.map((c) => `${c.method} ${c.url.pathname}`),
    ['POST /discounts', 'POST /discounts/d_1']
  );
  assert.equal(JSON.parse(calls[0].body).maxRedemptions, 1);
  assert.deepEqual(JSON.parse(calls[1].body), { maxRedemptions: null });
});

test('discounts.apply: a used-up code throws 410 DISCOUNT_USED_UP', async () => {
  globalThis.fetch = async (url, init) => {
    calls.push({ url: new URL(url), method: init.method });
    return new Response(JSON.stringify({ message: 'This code has been used up.', code: 'DISCOUNT_USED_UP' }), {
      status: 410,
    });
  };
  await assert.rejects(
    () => pf().discounts.apply('PRESS', 'p_1', { reservation: 'tok_1' }),
    (err) => {
      assert.equal(err.status, 410);
      assert.equal(err.code, 'DISCOUNT_USED_UP');
      assert.equal(err.message, 'This code has been used up.');
      return true;
    }
  );
  assert.equal(only().url.pathname, '/discounts/apply/PRESS/p_1');
  assert.equal(only().url.searchParams.get('reservation'), 'tok_1');
});

test('products.create sends priceCurrency and paymentLink (a EUR payment link)', async () => {
  nextBody = { _id: 'pl_1', name: 'Annual licence', price: 10000, priceCurrency: 'EUR', paymentLink: true };
  const product = await pf().products.create({
    name: 'Annual licence',
    price: 10000,
    priceCurrency: 'EUR',
    paymentLink: true,
    hasProductPage: 'no',
  });
  const call = only();
  assert.equal(call.method, 'POST');
  assert.equal(call.url.pathname, '/products');
  const body = JSON.parse(call.body);
  assert.equal(body.priceCurrency, 'EUR');
  assert.equal(body.paymentLink, true);
  assert.equal(product.priceCurrency, 'EUR');
  assert.equal(product.paymentLink, true);
});

test('products.update can clear priceCurrency with null', async () => {
  nextBody = { _id: 'p_1', priceCurrency: null };
  await pf().products.update('p_1', { priceCurrency: null });
  const call = only();
  assert.equal(call.url.pathname, '/products/update/p_1');
  assert.deepEqual(JSON.parse(call.body), { priceCurrency: null });
});
