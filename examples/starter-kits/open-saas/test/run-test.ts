// Runtime test of the Open SaaS Pocketsflow processor with an in-memory DB
// and a fake Pocketsflow API (no network).
process.env.POCKETSFLOW_API_KEY = "pk_test_x";
process.env.POCKETSFLOW_WEBHOOK_SECRET = "a".repeat(48);
process.env.PAYMENTS_HOBBY_SUBSCRIPTION_PLAN_ID = "offer_hobby";
process.env.PAYMENTS_PRO_SUBSCRIPTION_PLAN_ID = "offer_pro";
process.env.PAYMENTS_CREDITS_10_PLAN_ID = "prod_credits";

import assert from "node:assert/strict";
import { Prisma } from "@prisma/client";
import { generateWebhookSignatureHeader } from "pocketsflow";

const { pocketsflowPaymentProcessor: p } = await import("./src/payment/pocketsflow/paymentProcessor");
const { sent } = await import("./stubs/rt/email");

// In-memory Prisma delegates.
const users: any[] = [{ id: "u1", email: "ada@example.com", paymentProcessorUserId: "lemon_123", credits: 3, cancelAtPeriodEnd: false, subscriptionStatus: null }];
const match = (u: any, where: any) => Object.entries(where).every(([k, v]) => u[k] === v);
const User: any = {
  findUnique: async ({ where }: any) => { const u = users.find((u) => match(u, where)); return u ? { ...u } : null; },
  findUniqueOrThrow: async ({ where }: any) => { const u = users.find((u) => match(u, where)); if (!u) throw new Error("not found"); return { ...u }; },
  update: async ({ where, data }: any) => {
    const u = users.find((u) => match(u, where)); if (!u) throw new Error("update: not found " + JSON.stringify(where));
    for (const [k, v] of Object.entries<any>(data)) u[k] = v && typeof v === "object" && "increment" in v ? u[k] + v.increment : v;
    return { ...u };
  },
};
const events = new Set<string>();
const ProcessedWebhookEvent: any = {
  create: async ({ data }: any) => {
    if (events.has(data.paymentProcessorEventId)) throw new Prisma.PrismaClientKnownRequestError("dup", { code: "P2002", clientVersion: "6" });
    events.add(data.paymentProcessorEventId);
  },
  delete: async ({ where }: any) => { events.delete(where.paymentProcessorEventId); },
};

// Fake Pocketsflow API.
const calls: { method: string; url: URL; body?: any }[] = [];
let subscribers: any[] = [];
globalThis.fetch = (async (input: any, init: any) => {
  const url = new URL(input);
  calls.push({ method: init.method, url, body: init.body ? JSON.parse(init.body) : undefined });
  const json = (b: any) => new Response(JSON.stringify(b), { status: 200, headers: { "content-type": "application/json" } });
  if (url.pathname.endsWith("/checkout") || url.pathname.includes("checkout")) return json({ id: "cs_1", url: "https://app.pocketsflow.com/checkout/cs_1" });
  if (url.pathname === "/subscriptions/subscribers") {
    const ref = url.searchParams.get("clientReferenceId");
    return json({ subscribers: subscribers.filter((s) => !ref || s.clientReferenceId === ref), pagination: { hasMore: false } });
  }
  if (init.method === "PATCH" && url.pathname.startsWith("/subscriptions/subscribers/")) {
    const id = url.pathname.split("/").pop();
    const s = subscribers.find((s) => s._id === id); if (s) s.clientReferenceId = JSON.parse(init.body).clientReferenceId;
    return json({ subscriber: s });
  }
  if (url.pathname === "/payments") {
    const page = Number(url.searchParams.get("page"));
    return json(page === 1
      ? { payments: [{ amountBeforeTax: 10 }, { amountBeforeTax: 5, isRefunded: true }], pagination: { hasMore: true } }
      : { payments: [{ amount: 2.5 }], pagination: { hasMore: false } });
  }
  return new Response("{}", { status: 404 });
}) as any;

// Calls the webhook like Wasp's express route does (raw body).
async function deliver(event: any, { sign = true } = {}) {
  const body = Buffer.from(JSON.stringify({ created: Math.floor(Date.now() / 1000), ...event }));
  const headers: any = { "content-type": "application/json", "x-pocketsflow-event": event.type };
  headers["x-pocketsflow-signature-v2"] = sign ? generateWebhookSignatureHeader(body.toString(), process.env.POCKETSFLOW_WEBHOOK_SECRET!) : "t=1,v1=bad";
  let status = 0, payload: any;
  const res: any = { status(s: number) { status = s; return res; }, json(b: any) { payload = b; return res; }, send(b?: any) { payload = b; return res; } };
  await p.webhook({ body, headers } as any, res, { entities: { User, ProcessedWebhookEvent } } as any);
  return { status, payload };
}

let ok = 0;
const check = (name: string, fn: () => void) => { fn(); ok++; console.log("ok -", name); };

// 1. Checkout: user id becomes the processor user id (replacing a Lemon Squeezy one), checkout carries it.
const { session } = await p.createCheckoutSession({ userId: "u1", userEmail: "ada@example.com", paymentPlan: { id: "pro", effect: { kind: "subscription" } } as any, prismaUserDelegate: User });
check("checkout returns a redirect session", () => assert.deepEqual(session, { kind: "redirect", id: "cs_1", url: "https://app.pocketsflow.com/checkout/cs_1" }));
check("user id replaces the old processor id", () => assert.equal(users[0].paymentProcessorUserId, "u1"));
check("checkout body", () => assert.deepEqual(calls[0].body, {
  productId: "offer_pro", clientReferenceId: "u1", customerEmail: "ada@example.com",
  successUrl: "http://localhost:3000/checkout?status=success", cancelUrl: "http://localhost:3000/checkout?status=canceled",
}));

// 2. Credits: order.completed adds 10 credits once.
let r = await deliver({ id: "evt_order_1", type: "order.completed", clientReferenceId: "u1", product: { id: "prod_credits" }, customer: { email: "ada@example.com" } });
check("order.completed -> 200", () => assert.equal(r.status, 200));
check("credits +10", () => assert.equal(users[0].credits, 13));
check("datePaid set", () => assert.ok(users[0].datePaid instanceof Date));
r = await deliver({ id: "evt_order_1", type: "order.completed", clientReferenceId: "u1", product: { id: "prod_credits" } });
check("retried event grants nothing", () => { assert.equal(r.status, 200); assert.equal(users[0].credits, 13); });

// 3. Subscription activates: state is fetched from the API, not the payload.
subscribers = [
  { clientReferenceId: "u1", subscriptionId: "offer_hobby", status: "canceled", active: false, cancelAtPeriodEnd: false, currentPeriodEnd: null, portalUrl: "https://p/old" },
  { clientReferenceId: "someone", subscriptionId: "offer_pro", status: "active", active: true, portalUrl: "https://p/other" },
];
subscribers.unshift({ clientReferenceId: "u1", subscriptionId: "offer_pro", status: "active", active: true, cancelAtPeriodEnd: false, paused: false, currentPeriodEnd: "2027-01-09T15:00:00.000Z", portalUrl: "https://p/current" });
r = await deliver({ id: "evt_sub_1", type: "customer.subscription.created", clientReferenceId: "u1", subscription: { id: "offer_pro" } });
check("subscription.created -> active pro", () => {
  assert.equal(r.status, 200);
  assert.equal(users[0].subscriptionStatus, "active");
  assert.equal(users[0].subscriptionPlan, "pro");
  assert.equal(users[0].currentPeriodEnd.toISOString(), "2027-01-09T15:00:00.000Z");
});
check("subscriber lookup by clientReferenceId", () => assert.ok(calls.some((c) => c.url.searchParams.get("clientReferenceId") === "u1")));

// 4. Portal opens the active subscription.
assert.equal(await p.fetchCustomerPortalUrl({ userId: "u1", prismaUserDelegate: User }), "https://p/current"); ok++; console.log("ok - portal opens the active subscription");

// 5. Cancel scheduled -> stays active, cancel email sent once.
subscribers[0] = { ...subscribers[0], cancelAtPeriodEnd: true };
r = await deliver({ id: "evt_sub_2", type: "customer.subscription.updated", clientReferenceId: "u1" });
check("cancel scheduled keeps access + email", () => { assert.equal(users[0].subscriptionStatus, "active"); assert.equal(users[0].cancelAtPeriodEnd, true); assert.equal(sent.length, 1); });

// 6. Renewal payment: datePaid, no credits.
const before = users[0].credits;
r = await deliver({ id: "evt_inv_1", type: "invoice.payment_succeeded", clientReferenceId: "u1", subscription: { id: "offer_pro" }, billingReason: "renewal" });
check("renewal records payment without credits", () => { assert.equal(r.status, 200); assert.equal(users[0].credits, before); });

// 7. Paused -> paused status (no access in Open SaaS).
subscribers[0] = { ...subscribers[0], paused: true };
r = await deliver({ id: "evt_sub_3", type: "customer.subscription.pause", clientReferenceId: "u1" });
check("pause -> paused", () => assert.equal(users[0].subscriptionStatus, "paused"));

// 8. Ended -> canceled.
subscribers[0] = { ...subscribers[0], paused: false, status: "canceled", active: false };
r = await deliver({ id: "evt_sub_4", type: "customer.subscription.deleted", clientReferenceId: "u1" });
check("deleted -> canceled", () => assert.equal(users[0].subscriptionStatus, "canceled"));

// 9. A storefront sale without clientReferenceId is skipped with a 200.
r = await deliver({ id: "evt_x", type: "order.completed", product: { id: "prod_credits" } });
check("no clientReferenceId -> 200 skipped", () => { assert.equal(r.status, 200); assert.match(r.payload.error, /without clientReferenceId/); });

// 10. Unhandled event -> 200; bad signature -> 400.
r = await deliver({ id: "evt_y", type: "review.created", clientReferenceId: "u1" });
check("unhandled event -> 200", () => assert.equal(r.status, 200));
r = await deliver({ id: "evt_z", type: "order.completed", clientReferenceId: "u1" }, { sign: false });
check("bad signature -> 400", () => assert.equal(r.status, 400));

// 11. Old API that ignores the filter: other users' subscriptions never leak in.
subscribers = [{ clientReferenceId: "someone", subscriptionId: "offer_pro", status: "active", active: true }];
const { fetchPocketsflowSubscriptionState } = await import("./src/payment/pocketsflow/subscriptionState");
assert.equal(await fetchPocketsflowSubscriptionState("u1"), null); ok++; console.log("ok - another user's subscription is never picked");

// 12. A subscriber moved from Lemon Squeezy (no clientReferenceId) is linked by email.
users.push({ id: "u2", email: "moved@example.com", paymentProcessorUserId: "ls_cust_9", credits: 3, cancelAtPeriodEnd: false, subscriptionStatus: null });
subscribers = [{ _id: "sc_moved", clientReferenceId: null, subscriptionId: "offer_hobby", status: "active", active: true, cancelAtPeriodEnd: false, currentPeriodEnd: "2027-02-01T00:00:00.000Z", portalUrl: "https://p/moved" }];
r = await deliver({ id: "evt_moved", type: "customer.subscription.created", clientReferenceId: null, subscriptionCustomerId: "sc_moved", subscription: { id: "offer_hobby" }, customer: { email: "moved@example.com" } });
check("moved subscriber linked by email and synced", () => {
  assert.equal(r.status, 200);
  assert.equal(subscribers[0].clientReferenceId, "u2");
  assert.equal(users[1].paymentProcessorUserId, "u2");
  assert.equal(users[1].subscriptionStatus, "active");
  assert.equal(users[1].subscriptionPlan, "hobby");
});
r = await deliver({ id: "evt_stranger", type: "customer.subscription.created", subscriptionCustomerId: "sc_x", customer: { email: "nobody@example.com" } });
check("unknown email is skipped with 200", () => { assert.equal(r.status, 200); assert.match(r.payload.error, /without clientReferenceId/); });

// 13. Revenue: sums non-refunded payments over pages.
assert.equal(await p.fetchTotalRevenue(), 12.5); ok++; console.log("ok - total revenue over 2 pages, refunds excluded");

console.log(`\n${ok} checks passed`);
