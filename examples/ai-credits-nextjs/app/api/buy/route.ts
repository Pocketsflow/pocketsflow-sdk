import { pocketsflow } from "@/lib/pocketsflow";
import { packFor } from "@/lib/packs";
import { currentUser } from "@/lib/session";

/** Opens a checkout for one pack, tied to the signed-in user's id. */
export async function POST(req: Request) {
  const user = await currentUser();
  const { productId } = (await req.json().catch(() => ({}))) as { productId?: string };
  const pack = packFor(productId);
  if (!pack) return Response.json({ error: "Unknown pack" }, { status: 400 });

  const appUrl = process.env.APP_URL || "http://localhost:3000";
  const session = await pocketsflow().checkout.create({
    productId: pack.productId,
    clientReferenceId: user.id, // comes back on the webhook: no matching by email
    customerEmail: user.email,
    successUrl: `${appUrl}/?paid=1`,
    cancelUrl: `${appUrl}/`,
  });
  return Response.json({ url: session.url });
}
