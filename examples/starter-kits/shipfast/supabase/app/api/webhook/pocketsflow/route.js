// Replaces app/api/webhook/stripe/route.js (Supabase version).
// Same events and secret as the MongoDB version (see README).
import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { constructWebhookEvent } from "pocketsflow";
import { accessFromEvent, linkSubscriberToUser } from "@/libs/pocketsflow";
import config from "@/config";

export async function POST(req) {
  const raw = await req.text();

  let event;
  try {
    event = constructWebhookEvent(raw, req.headers, process.env.POCKETSFLOW_WEBHOOK_SECRET);
  } catch (err) {
    console.error(`Webhook signature verification failed. ${err.message}`);
    return NextResponse.json({ error: err.message }, { status: 400 });
  }

  const access = accessFromEvent(event);
  if (!access) return NextResponse.json({ ignored: event.type });

  const plan = config.pocketsflow.plans.find((p) => p.productId === access.priceId);
  if (access.hasAccess && !plan) return NextResponse.json({ ignored: "unknown product" });

  // Service role: the webhook has no signed-in user. Never expose this key.
  const supabase = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL,
    process.env.SUPABASE_SERVICE_ROLE_KEY,
  );

  try {
    const find = async (column, value) =>
      value
        ? (await supabase.from("profiles").select("*").eq(column, value).maybeSingle()).data
        : null;

    let profile =
      (await find("id", access.userId)) ||
      (await find("customer_id", access.customerId)) ||
      (await find("email", access.email));

    if (!profile) {
      if (!access.hasAccess || !access.email) return NextResponse.json({ ignored: "no user" });
      // Paid without an account: create the auth user; the profiles trigger
      // adds the row. They sign in with this email.
      const { data, error } = await supabase.auth.admin.createUser({
        email: access.email,
        email_confirm: true,
      });
      if (error) throw error;
      profile = { id: data.user.id, price_id: null };
    }

    if (!access.hasAccess && profile.price_id && access.priceId && profile.price_id !== access.priceId) {
      return NextResponse.json({ ignored: "another plan" });
    }

    const update = { has_access: access.hasAccess };
    if (access.customerId) update.customer_id = access.customerId;
    if (access.hasAccess) update.price_id = access.priceId;

    const { error } = await supabase.from("profiles").update(update).eq("id", profile.id);
    if (error) throw error;
    await linkSubscriberToUser(access, profile.id);
  } catch (e) {
    console.error("pocketsflow webhook: " + e.message, event.type);
    return NextResponse.json({ error: e.message }, { status: 500 });
  }

  return NextResponse.json({});
}
