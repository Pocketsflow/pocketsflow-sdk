// Replaces app/api/stripe/create-checkout/route.js. ButtonCheckout posts
// { productId, successUrl, cancelUrl } here and redirects to the `url`.
import { NextResponse } from "next/server";
import { auth } from "@/libs/next-auth"; // Supabase: see README
import connectMongo from "@/libs/mongoose";
import { createCheckout } from "@/libs/pocketsflow";
import config from "@/config";
import User from "@/models/User";

export async function POST(req) {
  const body = await req.json();

  if (!body.productId) {
    return NextResponse.json({ error: "Product ID is required" }, { status: 400 });
  }
  if (!body.successUrl || !body.cancelUrl) {
    return NextResponse.json({ error: "Success and cancel URLs are required" }, { status: 400 });
  }
  // Only sell what's in config.js: a buyer can't post any product id.
  if (!config.pocketsflow.plans.some((p) => p.productId === body.productId)) {
    return NextResponse.json({ error: "Unknown product" }, { status: 400 });
  }

  try {
    const session = await auth();
    await connectMongo();
    const user = session?.user?.id ? await User.findById(session.user.id) : null;

    const url = await createCheckout({
      productId: body.productId,
      successUrl: body.successUrl,
      cancelUrl: body.cancelUrl,
      // Signed-out buyers are fine: the webhook finds or creates the user by email.
      clientReferenceId: user?._id?.toString(),
      user,
    });

    return NextResponse.json({ url });
  } catch (e) {
    console.error(e);
    return NextResponse.json({ error: e?.message }, { status: 500 });
  }
}
