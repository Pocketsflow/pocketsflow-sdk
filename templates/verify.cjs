// Run with node pocketsflow/verify.cjs. No network, app configuration or real orders.
const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const { createPaymentHandlers, PAYMENT_PATHS, generateWebhookSignatureHeader } = require('pocketsflow');

async function verify(plan) {
  const secret = randomUUID();
  const origin = 'https://app.example';
  const productId = 'fixture_product';
  const subscription = plan.model === 'subscription';
  const buyer = 'fixture_buyer';
  let checkout,
    state = null,
    changes = 0,
    fail = false;
  const handlers = createPaymentHandlers({
    ...plan,
    productId,
    origin,
    webhookSecret: secret,
    buyer: async () => buyer,
    checkout: {
      async create(input) {
        checkout = input;
        return { url: 'https://checkout.example/session' };
      },
    },
    // Single-process fixture only. Replace with an atomic transaction in the app.
    async apply(change) {
      if (fail) throw new Error('Temporary database failure');
      const next = change.transition(state);
      if (next && (next.buyer === buyer || next.final)) {
        state = next;
        changes++;
      }
    },
  });
  const reply = await handlers.checkout(
    new Request(origin + PAYMENT_PATHS.checkout + '?ref=other', {
      method: 'POST',
      headers: { origin },
      body: 'productId=another',
    })
  );
  assert.equal(reply.status, 303);
  assert.deepEqual(checkout, {
    productId,
    clientReferenceId: buyer,
    successUrl: origin + '/',
    cancelUrl: origin + PAYMENT_PATHS.pricing,
  });
  assert.equal(state, null);

  const event = {
    id: 'evt_paid',
    created: 100,
    clientReferenceId: buyer,
    ...(subscription
      ? {
          type: 'customer.subscription.created',
          subscriptionCustomerId: 'sub_1',
          subscription: { id: productId },
          subscriptionCustomer: { active: true },
        }
      : {
          type: 'order.completed',
          order: { id: 'ord_1' },
          product: { id: productId },
          ...(plan.model === 'credits'
            ? { credits: { amount: plan.credits, source: 'product', variantId: null } }
            : {}),
        }),
  };
  async function send(delta = {}, tamper = false) {
    const raw = JSON.stringify({ ...event, ...delta });
    const signed = generateWebhookSignatureHeader(raw, secret);
    const result = await handlers.webhook(
      new Request(origin + PAYMENT_PATHS.webhook, {
        method: 'POST',
        body: raw + (tamper ? ' ' : ''),
        headers: { 'x-pocketsflow-signature-v2': signed },
      })
    );
    return result.status;
  }
  assert.equal(await send({}, true), 400);
  await send({ test: true });
  await send({ clientReferenceId: 'unknown' });
  await send({ [subscription ? 'subscription' : 'product']: { id: 'other' } });
  assert.equal(changes, 0);
  fail = true;
  assert.equal(await send(), 503);
  fail = false;
  assert.equal(await send(), 204);
  assert.equal(state.active, true);
  assert.equal(state.buyer, buyer);
  assert.equal(state.credits, plan.credits ?? 0);
  await send();
  await send({ id: 'evt_retry' });
  assert.equal(changes, 1);
  const end = {
    id: 'evt_end',
    created: 102,
    clientReferenceId: null,
    type: subscription ? 'customer.subscription.deleted' : 'order.refunded',
  };
  await send(end);
  await send();
  assert.equal(changes, 2);
  assert.equal(state.active, false);
  assert.equal(state.credits, 0);
  state = null;
  await send(end);
  await send();
  assert.equal(state.active, false);
  return [
    'server checkout',
    'signature',
    'buyer and product',
    'test isolation',
    'retry',
    'single grant',
    subscription ? 'cancellation' : 'refund',
    'out-of-order delivery',
  ];
}

module.exports = verify;
if (require.main === module) {
  verify(require('./plan.json')).then((checks) => console.log('Local simulation passed:', checks.join(', ')));
}
