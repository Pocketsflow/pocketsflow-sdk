// Idempotency-Key, safe retries and API key scopes (fetch stubbed, no network).
import { test, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { Pocketsflow, PocketsflowError, InsufficientScopeError } from '../dist/index.mjs';

const realFetch = globalThis.fetch;
let calls;
let replies;

beforeEach(() => {
  calls = [];
  replies = [];
  globalThis.fetch = async (url, init) => {
    calls.push({ url: new URL(url), method: init.method, headers: init.headers, body: init.body });
    const next = replies.shift() ?? { status: 200, body: { ok: true } };
    if (next.throws) throw next.throws;
    return new Response(JSON.stringify(next.body ?? {}), {
      status: next.status ?? 200,
      headers: next.headers ?? {},
    });
  };
});

afterEach(() => {
  globalThis.fetch = realFetch;
});

const pf = (extra = {}) =>
  new Pocketsflow({ apiKey: 'pk_test_123', baseUrl: 'https://api.example.test', ...extra });
const keyOf = (call) => call.headers['Idempotency-Key'];

test('every POST gets its own Idempotency-Key; GET gets none', async () => {
  const client = pf();
  await client.checkout.create({ productId: 'p1' });
  await client.checkout.create({ productId: 'p1' });
  await client.products.list();
  assert.match(keyOf(calls[0]), /^[0-9a-f-]{36}$/);
  assert.notEqual(keyOf(calls[0]), keyOf(calls[1]));
  assert.equal(keyOf(calls[2]), undefined);
});

test('withIdempotencyKey pins the key, and leaves the original client alone', async () => {
  const client = pf();
  const pinned = client.withIdempotencyKey('order-42');
  await pinned.checkout.create({ productId: 'p1' });
  await pinned.checkout.create({ productId: 'p1' });
  await client.checkout.create({ productId: 'p1' });
  assert.equal(keyOf(calls[0]), 'order-42');
  assert.equal(keyOf(calls[1]), 'order-42');
  assert.notEqual(keyOf(calls[2]), 'order-42');
  assert.equal(calls[0].headers.Authorization, 'Bearer pk_test_123');
});

test('an explicit per-method key wins over the automatic one', async () => {
  await pf().usage.report('mem_1', { meter: 'api_calls', quantity: 1, idempotencyKey: 'evt_1' });
  assert.equal(keyOf(calls[0]), 'evt_1');
  assert.equal(Object.keys(calls[0].headers).filter((h) => /idempotency-key/i.test(h)).length, 1);
});

test('a POST is retried after a dropped connection with the same key', async () => {
  replies.push({ throws: new TypeError('fetch failed') }, { status: 201, body: { id: 'cs_1' } });
  const session = await pf().checkout.create({ productId: 'p1' });
  assert.equal(session.id, 'cs_1');
  assert.equal(calls.length, 2);
  assert.equal(keyOf(calls[0]), keyOf(calls[1]));
});

test('502 / 504 and 409 IDEMPOTENCY_KEY_IN_USE are retried', async () => {
  replies.push(
    { status: 502, body: { message: 'bad gateway' } },
    { status: 409, body: { code: 'IDEMPOTENCY_KEY_IN_USE', message: 'running' }, headers: { 'Retry-After': '0' } },
    { status: 200, body: { id: 'cs_2' } },
  );
  const session = await pf().checkout.create({ productId: 'p1' });
  assert.equal(session.id, 'cs_2');
  assert.equal(calls.length, 3);
  assert.equal(new Set(calls.map(keyOf)).size, 1);
});

test('gives up after maxRetries and throws the last error', async () => {
  replies.push({ status: 504 }, { status: 504 });
  await assert.rejects(pf({ maxRetries: 1 }).products.list(), (err) => err.status === 504);
  assert.equal(calls.length, 2);
});

test('maxRetries: 0 turns retries off', async () => {
  replies.push({ throws: new TypeError('fetch failed') });
  await assert.rejects(pf({ maxRetries: 0 }).checkout.create({ productId: 'p1' }), PocketsflowError);
  assert.equal(calls.length, 1);
});

test('never retries a 4xx, a 500 or a 429', async () => {
  for (const status of [400, 422, 500, 429]) {
    calls = [];
    replies.push({ status, body: { message: 'no' } });
    await assert.rejects(pf().checkout.create({ productId: 'p1' }), (err) => err.status === status);
    assert.equal(calls.length, 1, `status ${status}`);
  }
});

test('enterprise (ek_) POSTs get no automatic key and are not retried', async () => {
  const ent = new Pocketsflow({ apiKey: 'ek_live_1', baseUrl: 'https://api.example.test' });
  replies.push({ throws: new TypeError('fetch failed') });
  await assert.rejects(ent.enterprise.subaccounts.create({ email: 'a@b.test' }), PocketsflowError);
  assert.equal(calls.length, 1);
  assert.equal(keyOf(calls[0]), undefined);
});

test('403 INSUFFICIENT_SCOPE -> InsufficientScopeError with the scopes', async () => {
  replies.push({
    status: 403,
    body: {
      error: 'insufficient_scope',
      code: 'INSUFFICIENT_SCOPE',
      message: 'This API key can\'t create or change things. It needs the "write" scope.',
      requiredScope: 'write',
      grantedScopes: ['read'],
    },
  });
  await assert.rejects(pf().products.create({ name: 'X', price: 5 }), (err) => {
    assert.ok(err instanceof InsufficientScopeError);
    assert.ok(err instanceof PocketsflowError);
    assert.equal(err.name, 'InsufficientScopeError');
    assert.equal(err.status, 403);
    assert.equal(err.code, 'INSUFFICIENT_SCOPE');
    assert.equal(err.requiredScope, 'write');
    assert.deepEqual(err.grantedScopes, ['read']);
    assert.match(err.message, /"write" scope/);
    return true;
  });
  assert.equal(calls.length, 1);
});
