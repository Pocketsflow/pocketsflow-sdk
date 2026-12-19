import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { randomUUID } from 'node:crypto';
import { createPaymentHandlers, generateWebhookSignatureHeader, servePaymentRoute } from '../dist/index.mjs';

const origin = 'https://app.example';
const webhookSecret = randomUUID();
const order = {
  id: 'evt_order',
  created: 123,
  type: 'order.completed',
  clientReferenceId: 'authenticated',
  order: { id: 'ord' },
  product: { id: 'prod' },
};
const subscription = {
  id: 'evt_start',
  created: 100,
  type: 'customer.subscription.created',
  clientReferenceId: 'authenticated',
  subscription: { id: 'prod' },
  subscriptionCustomerId: 'sub',
  subscriptionCustomer: { active: true },
};
function fixture(overrides = {}) {
  const states = new Map(),
    writes = [],
    requests = [];
  const handlers = createPaymentHandlers({
    name: 'Pro <b>',
    model: 'once',
    productId: 'prod',
    origin,
    webhookSecret,
    buyer: async () => 'authenticated',
    checkout: {
      async create(req) {
        requests.push(req);
        return { url: 'https://checkout.example/pay' };
      },
    },
    async apply(change) {
      const current = states.get(change.key) ?? null;
      const next = change.transition(current);
      if (next) {
        states.set(change.key, next);
        writes.push(next);
      }
    },
    ...overrides,
  });
  async function send(event) {
    const body = JSON.stringify(event);
    return handlers.webhook(
      new Request(origin, {
        method: 'POST',
        body,
        headers: { 'x-pocketsflow-signature-v2': generateWebhookSignatureHeader(body, webhookSecret) },
      })
    );
  }
  return { states, writes, requests, handlers, send };
}

test('invalid plans and untrusted return URLs are rejected', () => {
  for (const options of [
    { origin: 'http://app.example' },
    { origin: 'https://example.com/a' },
    { webhookSecret: '' },
    { productId: '' },
    { model: 'other' },
    { model: 'credits', credits: 0 },
    { model: 'credits', credits: 2.5 },
  ]) {
    assert.throws(() => fixture(options));
  }
});

test('checkout rejects unsigned sessions, cross-site forms and query overrides', async () => {
  const req = (from = origin) =>
    new Request('https://other.example/?ref=hacker', {
      method: 'POST',
      headers: { origin: from },
      body: 'productId=bad&successUrl=https://other.example',
    });
  const { handlers, requests } = fixture();
  assert.equal((await handlers.checkout(new Request(origin))).status, 405);
  assert.equal((await handlers.checkout(req('https://other.example'))).status, 403);
  assert.equal((await fixture({ buyer: async () => null }).handlers.checkout(req())).status, 401);
  assert.equal((await handlers.checkout(req())).status, 303);
  assert.deepEqual(requests, [
    {
      productId: 'prod',
      clientReferenceId: 'authenticated',
      successUrl: origin + '/',
      cancelUrl: origin + '/api/pocketsflow/pricing',
    },
  ]);
  assert.match(await handlers.pricing().text(), /Pro &lt;b&gt;/);
});

test('order credit grants are per order and refunds are terminal even without a buyer or product', async () => {
  const { send, states, writes } = fixture({ model: 'credits', credits: 50 });
  for (const delta of [
    { test: true },
    { type: 'other' },
    { product: { id: 'prod', variantId: 'variant' } },
    { credits: { amount: 4 } },
    { id: '' },
    { order: null },
    { clientReferenceId: null },
    { created: null },
  ])
    await send({ ...order, ...delta });
  assert.equal(writes.length, 0);
  await send(order);
  await send({ ...order, id: 'other' });
  assert.equal(states.get('order:ord').credits, 50);
  await send({ ...order, order: { id: 'ord2' }, id: 'e2' });
  await send({ ...order, type: 'order.refunded', id: 'refund', product: null, clientReferenceId: null });
  await send({ ...order, id: 'late' });
  assert.equal(writes.length, 3);
  assert.equal(states.get('order:ord').credits, 0);
  assert.equal(states.get('order:ord').buyer, 'authenticated');
  assert.equal(states.get('order:ord2').credits, 50);
});

test('subscriptions handle pause, resume, stale updates, account changes and terminal deletion', async () => {
  const { send, writes } = fixture({ model: 'subscription' });
  await send({ ...subscription, subscriptionCustomer: {} });
  await send({ ...subscription, subscription: { id: 'wrong' } });
  await send(subscription);
  const event = (action, created, active, extra = {}) =>
    send({
      ...subscription,
      type: 'customer.subscription.' + action,
      id: randomUUID(),
      created,
      clientReferenceId: null,
      subscriptionCustomer: { active },
      ...extra,
    });
  await event('pause', 101, true);
  await event('updated', 102, false);
  await event('updated', 100, true);
  await event('updated', 102, true);
  await event('updated', 103, true, { clientReferenceId: 'other' });
  await event('resumed', 104, true);
  await event('deleted', 105, undefined);
  await event('created', 106, true, { clientReferenceId: 'authenticated' });
  assert.deepEqual(
    writes.map((r) => r.active),
    [true, true, false, true, false]
  );
  assert.ok(writes.every((r) => r.buyer === 'authenticated'));
});

test('Node middleware preserves raw bodies and disagrees with modified signatures', async (t) => {
  const { handlers, writes } = fixture();
  const server = createServer((req, res) => servePaymentRoute('webhook', handlers, req, res));
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  t.after(() => server.close());
  const url = 'http://127.0.0.1:' + server.address().port;
  const raw = JSON.stringify(order, null, 2);
  const headers = { 'x-pocketsflow-signature-v2': generateWebhookSignatureHeader(raw, webhookSecret) };
  assert.equal((await fetch(url)).status, 405);
  assert.equal((await fetch(url, { headers, method: 'POST', body: raw + ' ' })).status, 400);
  assert.equal((await fetch(url, { headers, method: 'POST', body: raw })).status, 204);
  assert.equal(writes.length, 1);
});

test('updates before buyer mapping preserve the latest status without granting anonymous access', async () => {
  for (const active of [false, true]) {
    const { send, states } = fixture({ model: 'subscription' });
    const update = {
      ...subscription,
      id: 'evt_newer',
      type: 'customer.subscription.updated',
      clientReferenceId: null,
      created: 110,
      subscriptionCustomer: { active },
    };
    await send(update);
    const current = () => states.get('subscription:sub');
    assert.equal(current().buyer, null);
    assert.equal(current().active, false);
    await send({ ...subscription, subscriptionCustomer: { active: !active } });
    assert.equal(current().buyer, 'authenticated');
    assert.equal(current().created, 110);
    assert.equal(current().active, active);
    await send(update);
    assert.equal(current().active, active);
    await send({ ...update, id: 'evt_latest', created: 120, subscriptionCustomer: { active: !active } });
    assert.equal(current().active, !active);
  }
});
