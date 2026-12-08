import { pocketsflow } from "@/lib/pocketsflow";
import { planByKey } from "@/lib/plans";
import { currentUser } from "@/lib/session";

/** Opens the checkout for a plan, tied to the signed-in user's id. */
export async function POST(req: Request) {
  const user = await currentUser();
  const { plan: key } = (await req.json().catch(() => ({}))) as { plan?: string };
  const plan = planByKey(key);
  if (!plan) return Response.json({ error: "Unknown plan" }, { status: 400 });

  const appUrl = process.env.APP_URL || "http://localhost:3000";
  const session = await pocketsflow().checkout.create({
    productId: plan.offerId, // a subscription offer id works here too
    clientReferenceId: user.id, // replayed on every subscription webhook
    customerEmail: user.email,
    successUrl: `${appUrl}/?subscribed=1`,
    cancelUrl: `${appUrl}/`,
    metadata: { plan: plan.key },
  });
  return Response.json({ url: session.url });
}
