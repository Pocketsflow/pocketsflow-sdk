import { type NextRequest, NextResponse } from "next/server";
import { appUrl, findProduct, mode } from "@/lib/catalog";
import { pocketsflow } from "@/lib/pocketsflow";
import { currentUser } from "@/lib/session";

/** Every buy button is a link here: /checkout/pro?every=yearly */
export async function GET(req: NextRequest, { params }: RouteContext<"/checkout/[product]">) {
  const { product: key } = await params;
  const product = findProduct(key);
  if (!product) return NextResponse.redirect(`${appUrl()}/#pricing`);

  const user = await currentUser();
  if (!user) {
    const back = `${req.nextUrl.pathname}${req.nextUrl.search}`;
    return NextResponse.redirect(`${appUrl()}/sign-up?next=${encodeURIComponent(back)}`);
  }

  const ids = product.ids[mode()];
  let productId = ids.once;
  if (product.type === "subscription") {
    // Only what has a price today: an id of a plan you stopped selling stays in the file for the people on it.
    const asked = req.nextUrl.searchParams.get("every");
    const sold = (["monthly", "yearly"] as const).filter((every) => product.price[every] !== undefined);
    const every = sold.find((option) => option === asked) ?? sold[0];
    productId = every && ids[every];
  }
  if (!productId || !process.env.POCKETSFLOW_API_KEY) {
    console.error(`"${product.name}" can't be sold yet: add POCKETSFLOW_API_KEY to .env and run npm run setup.`);
    return NextResponse.redirect(`${appUrl()}/billing?problem=setup`);
  }

  try {
    const session = await pocketsflow().checkout.create({
      productId,
      clientReferenceId: user.id, // comes back on every webhook, so the payment finds its user
      customerEmail: user.email,
      successUrl: `${appUrl()}/billing?paid=${product.key}`,
      cancelUrl: `${appUrl()}/billing`,
    });
    return NextResponse.redirect(session.url, 303);
  } catch (error) {
    console.error("The checkout did not open:", error);
    return NextResponse.redirect(`${appUrl()}/billing?problem=checkout`);
  }
}
