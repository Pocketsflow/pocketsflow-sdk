import type { IncomingMessage, ServerResponse } from 'node:http';
import type { CreateCheckoutParams, WebhookEventPayload } from './types';
import { constructWebhookEvent } from './webhooks';

export type PaymentModel = 'once' | 'subscription' | 'credits';

export interface PaymentState {
  eventId: string;
  created: number;
  productId: string;
  buyer: string | null;
  active: boolean;
  /** Latest signed subscription status while waiting for a buyer reference. */
  pendingActive?: boolean;
  credits: number;
  /** A full refund or subscription deletion cannot be undone by late delivery. */
  final: boolean;
}

export interface PaymentChange {
  key: string;
  eventId: string;
  /** Call with the locked, current row. Returning null means no change. */
  transition(current: PaymentState | null): PaymentState | null;
}

export interface PaymentOptions {
  model: PaymentModel;
  name: string;
  /** Display only. The server-selected product determines the actual price. */
  priceLabel?: string;
  credits?: number;
  productId: string;
  origin: string;
  webhookSecret: string;
  checkout: { create(params: CreateCheckoutParams): Promise<{ url: string }> };
  /** Resolve from a trusted server session. Never use query or form fields. */
  buyer(req: Request): Promise<string | null>;
  /** In one transaction, deduplicate eventId, lock key, transition and fulfill.
   * Check that the buyer exists. Throw on transient errors to request retry. */
  apply: (change: PaymentChange) => Promise<void>;
}

type Event = WebhookEventPayload & {
  order?: { id?: string };
  product?: { id?: string; variantId?: string | null };
  subscription?: { id?: string };
  subscriptionCustomerId?: string;
  subscriptionCustomer?: { active?: boolean };
};

const subscriptionEvents = new Set([
  'customer.subscription.created',
  'customer.subscription.updated',
  'customer.subscription.deleted',
  'customer.subscription.pause',
  'customer.subscription.resumed',
]);
const validId = (id: unknown): id is string => typeof id === 'string' && !!id.trim() && id.length <= 256;

function changeFor(e: Event, config: PaymentOptions): PaymentChange | null {
  if (!e || e.test || !validId(e.id) || !Number.isSafeInteger(e.created) || e.created <= 0) return null;
  const { model, productId } = config;
  const subscription = model === 'subscription';
  const refunded = e.type === 'order.refunded';
  const final = refunded || e.type === 'customer.subscription.deleted';
  const id = subscription ? e.subscriptionCustomerId : e.order?.id;
  if (!validId(id)) return null;
  if (subscription) {
    if (!subscriptionEvents.has(e.type) || e.subscription?.id !== productId) return null;
    if (!final && typeof e.subscriptionCustomer?.active !== 'boolean') return null;
  } else {
    if (!refunded && e.type !== 'order.completed') return null;
    // Refunds may omit the buyer and product. Revoke by original order only.
    if (!refunded && (e.product?.id !== productId || e.product.variantId != null)) return null;
    if (refunded && e.product?.id && e.product.id !== productId) return null;
    if (
      !refunded &&
      model === 'credits' &&
      e.credits &&
      (e.credits.amount !== config.credits || e.credits.source !== 'product' || e.credits.variantId != null)
    )
      return null;
  }
  const ref = validId(e.clientReferenceId) ? e.clientReferenceId : null;
  if (!subscription && !final && !ref) return null;
  const active = !final && (!subscription || e.subscriptionCustomer?.active === true);
  return {
    key: (subscription ? 'subscription:' : 'order:') + id,
    eventId: e.id,
    transition(current) {
      if (current) {
        if (current.final || current.eventId === e.id || current.productId !== productId) return null;
        if (!final) {
          if (!subscription || (ref && current.buyer && current.buyer !== ref)) return null;
          // Prefer revocation when events have the same second-resolution timestamp.
          if (current.created > e.created || (current.created === e.created && active)) {
            // A delayed creation can supply the buyer, never a stale entitlement.
            if (current.buyer || !ref) return null;
            const { pendingActive, ...latest } = current;
            return { ...latest, buyer: ref, active: pendingActive === true };
          }
        }
      }
      const buyer = current?.buyer ?? (final ? null : ref);

      return {
        buyer,
        productId,
        active: !!buyer && active,
        ...(!buyer && !final ? { pendingActive: active } : {}),
        final,
        eventId: e.id,
        created: e.created,
        credits: active && model === 'credits' ? config.credits! : 0,
      };
    },
  };
}

const escapeHtml = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

export const PAYMENT_PATHS = {
  pricing: '/api/pocketsflow/pricing',
  checkout: '/api/pocketsflow/checkout',
  webhook: '/api/pocketsflow/webhook',
} as const;

/** A single server-selected product or offer. No account or environment access. */
export function createPaymentHandlers(config: PaymentOptions) {
  const { productId, origin, model, credits } = config;
  const url = new URL(origin);
  if (
    url.origin !== origin ||
    !(
      url.protocol === 'https:' ||
      (url.protocol === 'http:' && ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname))
    )
  ) {
    throw new Error('Use an HTTPS application origin or loopback HTTP origin');
  }
  if (
    !validId(productId) ||
    !config.webhookSecret?.trim() ||
    !config.apply ||
    !['once', 'subscription', 'credits'].includes(model) ||
    (model === 'credits' && (!Number.isSafeInteger(credits) || credits! <= 0))
  ) {
    throw new Error('Incomplete payment configuration');
  }

  function pricing(): Response {
    const label =
      model === 'credits' ? credits + ' credits' : model === 'subscription' ? 'Subscription' : 'One-time payment';
    return new Response(
      `<!doctype html><html lang="en"><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1"><title>Pricing</title>
<style>body{font:18px/1.5 system-ui;color:#132f33;background:#f4f7f6;margin:0;padding:12vh 5%}
main{max-width:26rem;margin:auto;background:white;border:1px solid #dce5e2;padding:2rem;border-radius:20px;overflow-wrap:anywhere}
h1{letter-spacing:-.04em}button{width:100%;border:0;background:#075e50;color:white;font:inherit;font-weight:bold;padding:1rem;border-radius:10px;cursor:pointer}</style>
<main><small>${label}</small><h1>${escapeHtml(config.name)}</h1><p>${escapeHtml(
        config.priceLabel || 'See current price at checkout'
      )}</p>
<form action="${
        PAYMENT_PATHS.checkout
      }" method="post"><button>Continue to checkout →</button></form></main></html>`,
      { headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' } }
    );
  }

  async function checkout(req: Request): Promise<Response> {
    if (req.method !== 'POST') return new Response(null, { status: 405 });
    if (req.headers.get('origin') !== origin) return new Response(null, { status: 403 });
    const buyer = await config.buyer(req);
    if (!validId(buyer)) return new Response('Sign in to continue', { status: 401 });
    const session = await config.checkout.create({
      productId,
      clientReferenceId: buyer,
      successUrl: origin + '/',
      cancelUrl: origin + PAYMENT_PATHS.pricing,
    });
    return Response.redirect(session.url, 303);
  }

  async function webhook(req: Request): Promise<Response> {
    if (req.method !== 'POST') return new Response(null, { status: 405 });
    const raw = new Uint8Array(await req.arrayBuffer());
    let event: Event;
    try {
      event = constructWebhookEvent<Event>(raw, req.headers, config.webhookSecret);
    } catch {
      return new Response('Invalid webhook', { status: 400 });
    }
    const change = changeFor(event, config);
    if (change) {
      try {
        await config.apply(change);
      } catch {
        return new Response('Retry later', { status: 503 });
      }
    }
    return new Response(null, { status: 204 });
  }

  return { pricing, checkout, webhook };
}

/** For Pages Router, Express (before body parsing) and node:http. */
export async function servePaymentRoute(
  route: keyof typeof PAYMENT_PATHS,
  handlers: ReturnType<typeof createPaymentHandlers>,
  req: IncomingMessage,
  res: ServerResponse
): Promise<void> {
  if (req.method !== (route === 'pricing' ? 'GET' : 'POST')) {
    res.writeHead(405).end();
    return;
  }
  const headers = new Headers();
  for (const [key, value] of Object.entries(req.headers)) {
    if (value !== undefined) headers.set(key, Array.isArray(value) ? value.join(', ') : value);
  }
  const chunks: Buffer[] = [];
  if (route === 'webhook') {
    let size = 0;
    for await (const chunk of req) {
      const bytes = Buffer.from(chunk);
      size += bytes.length;
      if (size > 1024 * 1024) {
        res.writeHead(413).end();
        return;
      }
      chunks.push(bytes);
    }
  }
  const request = new Request('http://localhost' + PAYMENT_PATHS[route], {
    method: req.method,
    headers,
    body: chunks.length ? Buffer.concat(chunks) : undefined,
  });
  const reply = await handlers[route](request);
  reply.headers.forEach((value, key) => res.setHeader(key, value));
  res.writeHead(reply.status).end(Buffer.from(await reply.arrayBuffer()));
}
