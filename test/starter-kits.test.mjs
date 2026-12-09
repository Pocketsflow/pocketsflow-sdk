// The starter-kit adapters in examples/starter-kits/ use only the public SDK.
// These tests load the ShipFast adapter against the built SDK and check the
// access decision for every webhook it handles, and the API calls it makes.
import { test, before, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';

let lib;
const realFetch = globalThis.fetch;
let calls;
let reply;

before(async () => {
  // The adapter imports "pocketsflow" (ShipFast installs it); point it at dist.
  const src = readFileSync(
    new URL('../examples/starter-kits/shipfast/libs/pocketsflow.js', import.meta.url),
    'utf8'
  ).replace('from "pocketsflow"', "from '../../dist/index.mjs'");
  const dir = new URL('./.tmp/', import.meta.url);
  mkdirSync(dir, { recursive: true });
  const file = new URL('shipfast-pocketsflow.mjs', dir);
  writeFileSync(file, src);
  process.env.POCKETSFLOW_API_KEY = 'pk_test_x';
  lib = await import(file.href);
});

beforeEach(() => {
  calls = [];
  reply = {};
  globalThis.fetch = async (url, init) => {
    calls.push({ url: new URL(url), method: init.method, body: init.body ? JSON.parse(init.body) : undefined });
    return new Response(JSON.stringify(reply), { status: 200, headers: { 'content-type': 'application/json' } });
  };
});

afterEach(() => {
  globalThis.fetch = realFetch;
});

const sub = (type, extra = {}) => ({
  id: 'evt_1',
  type,
  created: 1,
  clientReferenceId: 'user_1',
  subscriptionCustomerId: 'sc_1',
  subscription: { id: 'offer_pro', customerId: 'sc_1' },
  customer: { email: 'a@b.co' },
  ...extra,
});

test('shipfast: one-time order grants access to the product', () => {
  assert.deepEqual(
    lib.accessFromEvent({
      type: 'order.completed',
      clientReferenceId: 'user_1',
      product: { id: 'prod_1' },
      customer: { email: 'a@b.co' },
    }),
    { userId: 'user_1', email: 'a@b.co', customerId: null, priceId: 'prod_1', hasAccess: true }
  );
});

test('shipfast: refund revokes, without a clientReferenceId falls back to email', () => {
  assert.deepEqual(
    lib.accessFromEvent({ type: 'order.refunded', product: { id: 'prod_1' }, customer: { email: 'a@b.co' } }),
    { userId: null, email: 'a@b.co', customerId: null, priceId: 'prod_1', hasAccess: false }
  );
});

test('shipfast: subscription access follows subscriptionCustomer.active', () => {
  const created = lib.accessFromEvent(sub('customer.subscription.created', { subscriptionCustomer: { active: true } }));
  assert.equal(created.hasAccess, true);
  assert.equal(created.priceId, 'offer_pro');
  assert.equal(created.customerId, 'sc_1');

  const pastDue = lib.accessFromEvent(
    sub('customer.subscription.updated', { status: 'past_due', subscriptionCustomer: { status: 'past_due', active: false } })
  );
  assert.equal(pastDue.hasAccess, false);

  // Cancel scheduled: still active until the period ends.
  const scheduled = lib.accessFromEvent(
    sub('customer.subscription.updated', { subscriptionCustomer: { active: true, cancelAtPeriodEnd: true } })
  );
  assert.equal(scheduled.hasAccess, true);

  assert.equal(lib.accessFromEvent(sub('customer.subscription.resumed')).hasAccess, true);
  assert.equal(lib.accessFromEvent(sub('customer.subscription.deleted')).hasAccess, false);
});

test('shipfast: pause and unrelated events change nothing', () => {
  assert.equal(lib.accessFromEvent(sub('customer.subscription.pause')), null);
  assert.equal(lib.accessFromEvent({ type: 'review.created' }), null);
});

test('shipfast: createCheckout passes the user id and email, returns the url', async () => {
  reply = { id: 'cs_1', url: 'https://app.pocketsflow.com/checkout/x' };
  const url = await lib.createCheckout({
    productId: 'prod_1',
    successUrl: 'https://a.co/ok',
    cancelUrl: 'https://a.co/no',
    clientReferenceId: 'user_1',
    user: { email: 'a@b.co' },
  });
  assert.equal(url, 'https://app.pocketsflow.com/checkout/x');
  assert.equal(calls[0].method, 'POST');
  assert.match(calls[0].url.pathname, /checkout/);
  assert.deepEqual(calls[0].body, {
    productId: 'prod_1',
    successUrl: 'https://a.co/ok',
    cancelUrl: 'https://a.co/no',
    clientReferenceId: 'user_1',
    customerEmail: 'a@b.co',
  });
});

test('shipfast: portal opens the active subscription of that user only', async () => {
  reply = {
    subscribers: [
      { clientReferenceId: 'someone_else', active: true, portalUrl: 'https://x/other' },
      { clientReferenceId: 'user_1', active: false, portalUrl: 'https://x/old' },
      { clientReferenceId: 'user_1', active: true, portalUrl: 'https://x/current' },
    ],
    pagination: { hasMore: false },
  };
  assert.equal(await lib.createCustomerPortal({ clientReferenceId: 'user_1' }), 'https://x/current');
  assert.equal(calls[0].url.pathname, '/subscriptions/subscribers');
  assert.equal(calls[0].url.searchParams.get('clientReferenceId'), 'user_1');

  reply = { subscribers: [{ clientReferenceId: 'someone_else', active: true, portalUrl: 'https://x/other' }], pagination: {} };
  assert.equal(await lib.createCustomerPortal({ clientReferenceId: 'user_1' }), null);
});

test('shipfast: a moved subscriber (no user id) gets linked once the user is found', async () => {
  reply = { subscriber: { _id: 'sc_1', clientReferenceId: 'user_9' } };
  const moved = lib.accessFromEvent(sub('customer.subscription.created', { clientReferenceId: null, subscriptionCustomer: { active: true } }));
  assert.equal(moved.userId, null);
  await lib.linkSubscriberToUser(moved, 'user_9');
  assert.equal(calls.length, 1);
  assert.equal(calls[0].method, 'PATCH');
  assert.equal(calls[0].url.pathname, '/subscriptions/subscribers/sc_1');
  assert.deepEqual(calls[0].body, { clientReferenceId: 'user_9' });

  // Already linked, or a one-time order: no call.
  await lib.linkSubscriberToUser(lib.accessFromEvent(sub('customer.subscription.updated', { subscriptionCustomer: { active: true } })), 'user_1');
  await lib.linkSubscriberToUser(lib.accessFromEvent({ type: 'order.completed', product: { id: 'p' } }), 'user_1');
  assert.equal(calls.length, 1);
});
