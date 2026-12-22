/**
 * Test events for `pocketsflow trigger`: signed exactly like Pocketsflow
 * signs them, sent to the app's own webhook route. No tunnel, no payment.
 */
import * as crypto from 'node:crypto';
import {
  WEBHOOK_EVENT_HEADER,
  WEBHOOK_EVENT_ID_HEADER,
  WEBHOOK_SIGNATURE_V2_HEADER,
  generateWebhookSignatureHeader,
} from '../webhooks';

export const TRIGGER_EVENTS = [
  'order.completed',
  'order.refunded',
  'customer.subscription.created',
  'customer.subscription.updated',
  'customer.subscription.deleted',
] as const;
export type TriggerEvent = (typeof TRIGGER_EVENTS)[number];

/** Events a new webhook endpoint subscribes to. */
export const ENDPOINT_EVENTS: import('../types').WebhookEvent[] = [
  ...TRIGGER_EVENTS, 'customer.subscription.pause', 'customer.subscription.resumed',
  'invoice.payment_succeeded',
];

export function testEventBody(
  type: TriggerEvent,
  options: { productId?: string; ref?: string } = {}
): Record<string, unknown> {
  const stamp = Date.now();
  const id = `evt_test_${crypto.randomBytes(8).toString('hex')}`;
  const base = {
    id,
    type,
    created: Math.floor(stamp / 1000),
    test: true,
    clientReferenceId: options.ref ?? 'user_123',
    customer: { email: 'buyer@example.com' },
    metadata: {},
  };
  if (type.startsWith('order.')) {
    return {
      ...base,
      order: { id: `test_order_${stamp}` },
      product: { id: options.productId ?? 'test_product', variantId: null },
    };
  }
  const subscriber = `test_sub_${stamp}`;
  const active = type !== 'customer.subscription.deleted';
  return {
    ...base,
    subscriptionCustomerId: subscriber,
    subscription: { id: options.productId ?? 'test_offer', customerId: subscriber },
    subscriptionCustomer: {
      id: subscriber,
      status: active ? 'active' : 'canceled',
      active,
      cancelAtPeriodEnd: false,
      paused: false,
    },
    status: active ? 'active' : 'canceled',
  };
}

export interface SendResult {
  status: number;
  body: string;
}

export async function sendTestEvent(
  url: string,
  secret: string,
  event: Record<string, unknown> | string,
  /** For a body that is already text: sent byte for byte, with these headers. */
  sent: { type?: string; id?: string } = {}
): Promise<SendResult> {
  const body = typeof event === 'string' ? event : JSON.stringify(event);
  const { type, id } = typeof event === 'string' ? sent : event;
  const res = await fetch(url, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      'user-agent': 'Pocketsflow-CLI',
      [WEBHOOK_EVENT_HEADER]: String(type),
      [WEBHOOK_EVENT_ID_HEADER]: String(id),
      [WEBHOOK_SIGNATURE_V2_HEADER]: generateWebhookSignatureHeader(body, secret),
    },
    body,
    signal: AbortSignal.timeout(15_000),
  });
  return { status: res.status, body: (await res.text()).slice(0, 300) };
}

/** A secret for local development, until a deployed endpoint has its own. */
export function localWebhookSecret(): string {
  return `whsec_local_${crypto.randomBytes(24).toString('hex')}`;
}
