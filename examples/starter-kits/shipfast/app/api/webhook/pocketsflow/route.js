// Replaces app/api/webhook/stripe/route.js (MongoDB version).
// Pocketsflow dashboard -> Developers -> Webhooks: point an endpoint at
// https://<your-domain>/api/webhook/pocketsflow and select order.completed,
// order.refunded and customer.subscription.created, .updated, .deleted,
// .resumed. Put its signing secret in POCKETSFLOW_WEBHOOK_SECRET.
import { NextResponse } from "next/server";
import { constructWebhookEvent } from "pocketsflow";
import connectMongo from "@/libs/mongoose";
import { accessFromEvent, linkSubscriberToUser } from "@/libs/pocketsflow";
import config from "@/config";
import User from "@/models/User";

export async function POST(req) {
  const raw = await req.text(); // the exact bytes, before any JSON parsing

  let event;
  try {
    event = constructWebhookEvent(raw, req.headers, process.env.POCKETSFLOW_WEBHOOK_SECRET);
  } catch (err) {
    console.error(`Webhook signature verification failed. ${err.message}`);
    return NextResponse.json({ error: err.message }, { status: 400 });
  }

  const access = accessFromEvent(event);
  if (!access) return NextResponse.json({ ignored: event.type });

  // Granting access needs a plan from config.js. A sale of another product
  // (e.g. from your Pocketsflow storefront) is not for this app.
  const plan = config.pocketsflow.plans.find((p) => p.productId === access.priceId);
  if (access.hasAccess && !plan) return NextResponse.json({ ignored: "unknown product" });

  try {
    await connectMongo();

    let user =
      (access.userId && (await User.findById(access.userId))) ||
      (access.customerId && (await User.findOne({ customerId: access.customerId }))) ||
      (access.email && (await User.findOne({ email: access.email })));

    if (!user) {
      if (!access.hasAccess || !access.email) return NextResponse.json({ ignored: "no user" });
      // Paid without an account (ShipFast does the same): create it, so they
      // can sign in with that email and have access.
      user = await User.create({ email: access.email, name: access.email.split("@")[0] });
    }

    // A refund or cancel only revokes the plan it is about.
    if (!access.hasAccess && user.priceId && access.priceId && user.priceId !== access.priceId) {
      return NextResponse.json({ ignored: "another plan" });
    }

    if (access.customerId) user.customerId = access.customerId;
    if (access.hasAccess) user.priceId = access.priceId;
    user.hasAccess = access.hasAccess;
    await user.save();
    await linkSubscriberToUser(access, user._id);

    // Extra: send an email, grant credits, etc.
  } catch (e) {
    console.error("pocketsflow webhook: " + e.message, event.type);
    // Non-2xx: Pocketsflow retries the same event (same `id`) later.
    return NextResponse.json({ error: e.message }, { status: 500 });
  }

  return NextResponse.json({});
}
