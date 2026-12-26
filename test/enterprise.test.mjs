// Pocketsflow Enterprise (`pf.enterprise.*`, /v1/enterprise): every method's
// route, method, query / body and the enterprise key, with fetch stubbed.
import { test, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { Pocketsflow, PocketsflowError } from '../dist/index.mjs';

const KEY = 'ek_live_0123456789abcdef';
const realFetch = globalThis.fetch;
let calls;
let nextBody;
let nextStatus;

beforeEach(() => {
  calls = [];
  nextBody = {};
  nextStatus = 200;
  globalThis.fetch = async (url, init) => {
    calls.push({ url: new URL(url), method: init.method, body: init.body, headers: init.headers });
    return new Response(JSON.stringify(nextBody), { status: nextStatus });
  };
});

afterEach(() => {
  globalThis.fetch = realFetch;
});

const pf = () => new Pocketsflow({ apiKey: KEY, baseUrl: 'https://api.example.test' });
const only = () => {
  assert.equal(calls.length, 1);
  return calls[0];
};
const query = (call) => Object.fromEntries(call.url.searchParams);
const row = {
  userId: 'auth0|u1',
  name: 'Maya Chen',
  email: 'maya@example.com',
  subdomain: 'maya',
  createdAt: '2026-11-01T10:00:00.000Z',
  canSell: true,
  payoutsHeld: false,
  verification: 'verified',
  volumeUsd: 1840.5,
  transactions: 42,
  balanceUsd: null,
};

test('the enterprise key is sent as the bearer token', async () => {
  await pf().enterprise.subaccounts.list();
  assert.equal(only().headers.Authorization, `Bearer ${KEY}`);
});

test('subaccounts.list -> GET /v1/enterprise/subaccounts with search, filter and paging', async () => {
  nextBody = { items: [row], page: 2, pageSize: 50, total: 51 };
  const page = await pf().enterprise.subaccounts.list({ search: 'maya', filter: 'held', page: 2, pageSize: 50 });
  const call = only();
  assert.equal(call.method, 'GET');
  assert.equal(call.url.pathname, '/v1/enterprise/subaccounts');
  assert.deepEqual(query(call), { search: 'maya', filter: 'held', page: '2', pageSize: '50' });
  assert.equal(call.body, undefined);
  assert.equal(page.items[0].userId, 'auth0|u1');
  assert.equal(page.total, 51);
});

test('subaccounts.list without params sends no query', async () => {
  await pf().enterprise.subaccounts.list();
  assert.equal(only().url.search, '');
});

test('subaccounts.get -> GET /v1/enterprise/subaccounts/{userId} (encoded)', async () => {
  nextBody = { profile: { userId: 'auth0|u1' }, stats: { volumeUsd: 10 }, partner: { error: 'x' } };
  const detail = await pf().enterprise.subaccounts.get('auth0|u1');
  const call = only();
  assert.equal(call.method, 'GET');
  assert.equal(call.url.pathname, '/v1/enterprise/subaccounts/auth0%7Cu1');
  assert.equal(call.headers.Authorization, `Bearer ${KEY}`);
  assert.equal(detail.profile.userId, 'auth0|u1');
});

test('subaccounts.listProducts -> GET /v1/enterprise/subaccounts/{userId}/products with paging', async () => {
  nextBody = { items: [{ id: 'p1', name: 'Guide', priceUsd: 29, status: 'published', sales: 3 }], page: 1, pageSize: 10, total: 1 };
  const page = await pf().enterprise.subaccounts.listProducts('u1', { page: 1, pageSize: 10 });
  const call = only();
  assert.equal(call.method, 'GET');
  assert.equal(call.url.pathname, '/v1/enterprise/subaccounts/u1/products');
  assert.deepEqual(query(call), { page: '1', pageSize: '10' });
  assert.equal(page.items[0].sales, 3);
});

test('subaccounts.getBalance -> GET /v1/enterprise/subaccounts/{userId}/balance', async () => {
  nextBody = {
    userId: 'u1',
    accountId: 'acct_1',
    status: 'active',
    balances: [{ currency: 'USD', available: '1250.00', pending: '80.00', usd: 1330 }],
  };
  const balance = await pf().enterprise.subaccounts.getBalance('u1');
  const call = only();
  assert.equal(call.method, 'GET');
  assert.equal(call.url.pathname, '/v1/enterprise/subaccounts/u1/balance');
  assert.equal(balance.balances[0].available, '1250.00');
});

for (const [method, action] of [
  ['pause', 'pause'],
  ['unpause', 'unpause'],
  ['holdPayouts', 'hold-payouts'],
  ['releasePayouts', 'release-payouts'],
]) {
  test(`subaccounts.${method} -> POST /v1/enterprise/subaccounts/{userId}/${action} with the reason`, async () => {
    nextBody = row;
    const updated = await pf().enterprise.subaccounts[method]('u1', { reason: 'Chargeback review' });
    const call = only();
    assert.equal(call.method, 'POST');
    assert.equal(call.url.pathname, `/v1/enterprise/subaccounts/u1/${action}`);
    assert.deepEqual(JSON.parse(call.body), { reason: 'Chargeback review' });
    assert.equal(call.headers.Authorization, `Bearer ${KEY}`);
    assert.equal(call.headers['Content-Type'], 'application/json');
    assert.equal(updated.userId, 'auth0|u1');
  });

  test(`subaccounts.${method} without a reason sends an empty object`, async () => {
    await pf().enterprise.subaccounts[method]('u1');
    assert.deepEqual(JSON.parse(only().body), {});
  });
}

test('subaccounts.unpause 409 platform_hold throws a PocketsflowError with the code', async () => {
  nextStatus = 409;
  nextBody = { code: 'platform_hold', message: "This account is on hold by the platform, so it can't be resumed here." };
  await assert.rejects(pf().enterprise.subaccounts.unpause('u1'), (err) => {
    assert.ok(err instanceof PocketsflowError);
    assert.equal(err.status, 409);
    assert.equal(err.code, 'platform_hold');
    assert.match(err.message, /on hold by the platform/);
    return true;
  });
});

test('transactions.list -> GET /v1/enterprise/transactions with every filter', async () => {
  nextBody = { items: [], page: 1, pageSize: 25, total: 0 };
  await pf().enterprise.transactions.list({
    search: 'buyer@example.com',
    status: 'refunded',
    userId: 'u1',
    from: '2026-11-01',
    to: '2026-11-30',
    page: 3,
    pageSize: 100,
  });
  const call = only();
  assert.equal(call.method, 'GET');
  assert.equal(call.url.pathname, '/v1/enterprise/transactions');
  assert.deepEqual(query(call), {
    search: 'buyer@example.com',
    status: 'refunded',
    userId: 'u1',
    from: '2026-11-01',
    to: '2026-11-30',
    page: '3',
    pageSize: '100',
  });
});

test('withdrawals.list -> GET /v1/enterprise/withdrawals with status, userId and paging', async () => {
  nextBody = { items: [{ id: 'w1', status: 'pending', amount: '500.00', currency: 'USD', usd: 500 }], page: 1, pageSize: 25, total: 1 };
  const page = await pf().enterprise.withdrawals.list({ status: 'pending', userId: 'u1', page: 1 });
  const call = only();
  assert.equal(call.method, 'GET');
  assert.equal(call.url.pathname, '/v1/enterprise/withdrawals');
  assert.deepEqual(query(call), { status: 'pending', userId: 'u1', page: '1' });
  assert.equal(page.items[0].amount, '500.00');
});

test('withdrawals.approve -> POST /v1/enterprise/withdrawals/{id}/approve with no body', async () => {
  nextBody = { id: 'w1', status: 'paid', decidedBy: 'api_key:k1' };
  const res = await pf().enterprise.withdrawals.approve('w1');
  const call = only();
  assert.equal(call.method, 'POST');
  assert.equal(call.url.pathname, '/v1/enterprise/withdrawals/w1/approve');
  assert.equal(call.body, undefined);
  assert.equal(call.headers.Authorization, `Bearer ${KEY}`);
  assert.equal(res.status, 'paid');
});

test('withdrawals.approve 503 partner_unavailable throws with status and code', async () => {
  nextStatus = 503;
  nextBody = { code: 'partner_unavailable', message: 'The payout is taking longer than usual. Try approving again in a moment.' };
  await assert.rejects(pf().enterprise.withdrawals.approve('w1'), (err) => {
    assert.ok(err instanceof PocketsflowError);
    assert.equal(err.status, 503);
    assert.equal(err.code, 'partner_unavailable');
    return true;
  });
});

test('withdrawals.reject -> POST /v1/enterprise/withdrawals/{id}/reject with the reason', async () => {
  nextBody = { id: 'w1', status: 'rejected', reason: 'Duplicate request' };
  const res = await pf().enterprise.withdrawals.reject('w1', { reason: 'Duplicate request' });
  const call = only();
  assert.equal(call.method, 'POST');
  assert.equal(call.url.pathname, '/v1/enterprise/withdrawals/w1/reject');
  assert.deepEqual(JSON.parse(call.body), { reason: 'Duplicate request' });
  assert.equal(res.reason, 'Duplicate request');
});

test('withdrawals.reject without a reason sends an empty object', async () => {
  await pf().enterprise.withdrawals.reject('w1');
  assert.deepEqual(JSON.parse(only().body), {});
});

test('earnings.list -> GET /v1/enterprise/earnings with from, to and paging', async () => {
  nextBody = {
    totals: { accruedUsd: 120.5, settledUsd: 100, unsettledUsd: 20.5 },
    items: [{ id: 'e1', kind: 'sale', amountUsd: 1.5, rate: 0.015 }],
    settlements: [{ id: 's1', status: 'paid', method: 'wire' }],
    page: 1,
    pageSize: 25,
    total: 1,
  };
  const earnings = await pf().enterprise.earnings.list({ from: '2026-11-01', to: '2026-11-30', page: 1, pageSize: 25 });
  const call = only();
  assert.equal(call.method, 'GET');
  assert.equal(call.url.pathname, '/v1/enterprise/earnings');
  assert.deepEqual(query(call), { from: '2026-11-01', to: '2026-11-30', page: '1', pageSize: '25' });
  assert.equal(earnings.totals.unsettledUsd, 20.5);
  assert.equal(earnings.settlements[0].method, 'wire');
});

test('ids are encoded as one path segment', async () => {
  await pf().enterprise.withdrawals.approve('../subaccounts/u1/pause');
  assert.equal(only().url.pathname, '/v1/enterprise/withdrawals/..%2Fsubaccounts%2Fu1%2Fpause/approve');
});

test('a 401 for a creator key surfaces the API message', async () => {
  nextStatus = 401;
  nextBody = { code: 'unauthorized', message: 'Use an enterprise API key (ek_live_…).' };
  await assert.rejects(
    new Pocketsflow({ apiKey: 'pk_live_x', baseUrl: 'https://api.example.test' }).enterprise.earnings.list(),
    (err) => err instanceof PocketsflowError && err.status === 401 && err.code === 'unauthorized'
  );
});

test('subaccounts.setWithdrawalApproval -> PUT /v1/enterprise/subaccounts/{userId}/withdrawal-approval with the mode', async () => {
  nextBody = { ...row, withdrawalApproval: 'required', approvalRequired: true, partnerAccountId: 'biz_A', partnerSandboxAccountId: null };
  const res = await pf().enterprise.subaccounts.setWithdrawalApproval('auth0|u1', 'required');
  const call = only();
  assert.equal(call.method, 'PUT');
  assert.equal(call.url.pathname, '/v1/enterprise/subaccounts/auth0%7Cu1/withdrawal-approval');
  assert.deepEqual(JSON.parse(call.body), { mode: 'required' });
  assert.equal(res.withdrawalApproval, 'required');
  assert.equal(res.approvalRequired, true);
});

test('settings.getPayouts / setPayouts -> /v1/enterprise/settings/payouts', async () => {
  nextBody = { approvalRequired: false };
  const got = await pf().enterprise.settings.getPayouts();
  assert.equal(calls[0].method, 'GET');
  assert.equal(calls[0].url.pathname, '/v1/enterprise/settings/payouts');
  assert.equal(got.approvalRequired, false);
  await pf().enterprise.settings.setPayouts({ approvalRequired: true });
  assert.equal(calls[1].method, 'PUT');
  assert.equal(calls[1].url.pathname, '/v1/enterprise/settings/payouts');
  assert.deepEqual(JSON.parse(calls[1].body), { approvalRequired: true });
});

test('settings.getDesign / setDesign -> /v1/enterprise/settings/design', async () => {
  nextBody = { layout: 'bank_first' };
  const got = await pf().enterprise.settings.getDesign();
  assert.equal(calls[0].method, 'GET');
  assert.equal(calls[0].url.pathname, '/v1/enterprise/settings/design');
  assert.equal(got.layout, 'bank_first');
  await pf().enterprise.settings.setDesign({ layout: 'checkout_first' });
  assert.equal(calls[1].method, 'PUT');
  assert.equal(calls[1].url.pathname, '/v1/enterprise/settings/design');
  assert.deepEqual(JSON.parse(calls[1].body), { layout: 'checkout_first' });
});

test('partner.get -> GET /v1/enterprise/partner/live/{path} with the query (arrays repeat)', async () => {
  nextBody = { data: [{ id: 'pay_1' }], page_info: {} };
  const res = await pf().enterprise.partner.get('payments', { company_id: 'biz_A', 'statuses[]': ['paid', 'refunded'], first: 10, after: undefined });
  const call = only();
  assert.equal(call.method, 'GET');
  assert.equal(call.url.pathname, '/v1/enterprise/partner/live/payments');
  assert.deepEqual(call.url.searchParams.getAll('statuses[]'), ['paid', 'refunded']);
  assert.equal(call.url.searchParams.get('company_id'), 'biz_A');
  assert.equal(call.url.searchParams.get('first'), '10');
  assert.equal(call.url.searchParams.has('after'), false);
  assert.equal(call.body, undefined);
  assert.equal(call.headers.Authorization, `Bearer ${KEY}`);
  assert.equal(res.data[0].id, 'pay_1');
});

test('partner.request POST in sandbox sends the body and encodes each segment', async () => {
  await pf().enterprise.partner.request('POST', '/payments/pay x/refund/', { mode: 'sandbox', body: { partial_amount: 5 } });
  const call = only();
  assert.equal(call.method, 'POST');
  assert.equal(call.url.pathname, '/v1/enterprise/partner/sandbox/payments/pay%20x/refund');
  assert.deepEqual(JSON.parse(call.body), { partial_amount: 5 });
});

test('partner.request refuses empty or dot segments without calling the API', async () => {
  for (const bad of ['', '/', 'payments//x', 'payments/../companies', './payments']) {
    await assert.rejects(pf().enterprise.partner.request('GET', bad), /Invalid partner path/);
  }
  assert.equal(calls.length, 0);
});

test('partner 404 (not yours) surfaces as a PocketsflowError', async () => {
  nextStatus = 404;
  nextBody = { error: 'Not found.', code: 'not_found' };
  await assert.rejects(pf().enterprise.partner.get('payments/pay_other'), (err) => {
    assert.ok(err instanceof PocketsflowError);
    assert.equal(err.status, 404);
    return true;
  });
});

test('3.13.0 reads: workspace, overview, audit, transaction, customers, withdrawal, payouts', async () => {
  const client = pf();
  await client.enterprise.workspace.get();
  await client.enterprise.workspace.overview({ range: '90d' });
  await client.enterprise.audit.list({ page: 2, who: 'subaccounts' });
  await client.enterprise.transactions.get('s/1');
  await client.enterprise.customers.list({ userId: 'auth0|u1', search: 'b@', from: '2026-11-01' });
  await client.enterprise.customers.get('c1');
  await client.enterprise.withdrawals.get('w1');
  await client.enterprise.subaccounts.listPayouts('auth0|u1', { limit: 25 });
  assert.deepEqual(
    calls.map((c) => `${c.method} ${c.url.pathname}${c.url.search}`),
    [
      'GET /v1/enterprise/workspace',
      'GET /v1/enterprise/overview?range=90d',
      'GET /v1/enterprise/audit?page=2&who=subaccounts',
      'GET /v1/enterprise/transactions/s%2F1',
      'GET /v1/enterprise/customers?userId=auth0%7Cu1&search=b%40&from=2026-11-01',
      'GET /v1/enterprise/customers/c1',
      'GET /v1/enterprise/withdrawals/w1',
      'GET /v1/enterprise/subaccounts/auth0%7Cu1/payouts?limit=25',
    ]
  );
});

test('CSV exports resolve with the raw text', async () => {
  globalThis.fetch = async (url, init) => {
    calls.push({ url: new URL(url), method: init.method });
    return new Response('date,amount\n2026-11-01,49.00\n', { status: 200, headers: { 'content-type': 'text/csv' } });
  };
  const csv = await pf().enterprise.transactions.exportCsv({ status: 'refunded', from: '2026-11-01' });
  assert.equal(csv, 'date,amount\n2026-11-01,49.00\n');
  assert.equal(calls[0].url.pathname, '/v1/enterprise/transactions/export.csv');
  assert.deepEqual(query(calls[0]), { status: 'refunded', from: '2026-11-01' });
  await pf().enterprise.earnings.exportCsv({ to: '2026-11-30' });
  assert.equal(calls[1].url.pathname, '/v1/enterprise/earnings/export.csv');
});

test('settings: brand, SEO, features and your fees send their bodies', async () => {
  const client = pf();
  await client.enterprise.settings.setBrand({ name: 'Acme Pay', brand: { primaryColor: '#112233' } });
  await client.enterprise.settings.setSeo({ title: 'Acme Pay', description: 'Sell online' });
  await client.enterprise.settings.setFeatures({ cards: false });
  await client.enterprise.settings.setFees({ tenantMarkupRate: 0.02 });
  await client.enterprise.settings.setWithdrawalFee({ tenantWithdrawalRate: 0.005, tenantWithdrawalFixedUsd: 1 });
  assert.deepEqual(calls.map((c) => [c.method, c.url.pathname, JSON.parse(c.body)]), [
    ['PUT', '/v1/enterprise/settings/brand', { name: 'Acme Pay', brand: { primaryColor: '#112233' } }],
    ['PUT', '/v1/enterprise/settings/seo', { title: 'Acme Pay', description: 'Sell online' }],
    ['PUT', '/v1/enterprise/settings/features', { features: { cards: false } }],
    ['PUT', '/v1/enterprise/settings/fees', { tenantMarkupRate: 0.02 }],
    ['PUT', '/v1/enterprise/settings/fees', { tenantWithdrawalRate: 0.005, tenantWithdrawalFixedUsd: 1 }],
  ]);
});

test('webhooks: create, update, delete (204), test, rotate, deliveries, redeliver', async () => {
  const client = pf();
  await client.enterprise.webhooks.create({ url: 'https://example.com/h', events: ['sale.paid'] });
  await client.enterprise.webhooks.update('w1', { active: false });
  globalThis.fetch = async (url, init) => {
    calls.push({ url: new URL(url), method: init.method, body: init.body });
    return new Response(null, { status: 204 });
  };
  assert.equal(await client.enterprise.webhooks.delete('w1'), undefined);
  globalThis.fetch = async (url, init) => {
    calls.push({ url: new URL(url), method: init.method, body: init.body });
    return new Response('{}', { status: 200 });
  };
  await client.enterprise.webhooks.test('w1');
  await client.enterprise.webhooks.rotateSecret('w1');
  await client.enterprise.webhooks.listDeliveries('w1', { status: 'failed', pageSize: 10 });
  await client.enterprise.webhooks.redeliver('w1', 'd/1');
  assert.deepEqual(
    calls.map((c) => `${c.method} ${c.url.pathname}${c.url.search}`),
    [
      'POST /v1/enterprise/webhooks',
      'PATCH /v1/enterprise/webhooks/w1',
      'DELETE /v1/enterprise/webhooks/w1',
      'POST /v1/enterprise/webhooks/w1/test',
      'POST /v1/enterprise/webhooks/w1/rotate-secret',
      'GET /v1/enterprise/webhooks/w1/deliveries?status=failed&pageSize=10',
      'POST /v1/enterprise/webhooks/w1/deliveries/d%2F1/redeliver',
    ]
  );
  assert.deepEqual(JSON.parse(calls[0].body), { url: 'https://example.com/h', events: ['sale.paid'] });
  assert.deepEqual(JSON.parse(calls[1].body), { active: false });
});

test('mcp.send posts the JSON-RPC message with the enterprise key', async () => {
  nextBody = { jsonrpc: '2.0', id: 1, result: { tools: [] } };
  const out = await pf().enterprise.mcp.send({ jsonrpc: '2.0', id: 1, method: 'tools/list' });
  const call = only();
  assert.equal(call.method, 'POST');
  assert.equal(call.url.pathname, '/v1/enterprise/mcp');
  assert.equal(call.headers.Authorization, `Bearer ${KEY}`);
  assert.deepEqual(JSON.parse(call.body), { jsonrpc: '2.0', id: 1, method: 'tools/list' });
  assert.deepEqual(out.result, { tools: [] });
});

test('subaccounts.create() posts the seller and returns the invited account', async () => {
  nextStatus = 201;
  nextBody = {
    userId: 'ent|u1',
    email: 'maya@example.com',
    name: 'Maya Chen',
    status: 'invited',
    inviteSent: true,
    setPasswordUrl: 'https://app.acmepay.com/forgot-password?email=maya%40example.com',
    createdAt: '2026-12-03T10:00:00.000Z',
  };
  const seller = await pf().enterprise.subaccounts.create({ email: 'maya@example.com', name: 'Maya Chen' });
  const call = only();
  assert.equal(call.method, 'POST');
  assert.equal(call.url.pathname, '/v1/enterprise/subaccounts');
  assert.deepEqual(JSON.parse(call.body), { email: 'maya@example.com', name: 'Maya Chen' });
  assert.equal(seller.userId, 'ent|u1');
  assert.equal(seller.status, 'invited');
});

test('subaccounts.create() throws subaccount_exists with the existing userId', async () => {
  nextStatus = 409;
  nextBody = { code: 'subaccount_exists', message: 'A sub-account with this email already exists.', userId: 'ent|u1' };
  await assert.rejects(
    pf().enterprise.subaccounts.create({ email: 'maya@example.com', sendInvite: false }),
    (error) =>
      error instanceof PocketsflowError &&
      error.status === 409 &&
      error.code === 'subaccount_exists' &&
      error.body.userId === 'ent|u1'
  );
  assert.deepEqual(JSON.parse(only().body), { email: 'maya@example.com', sendInvite: false });
});
