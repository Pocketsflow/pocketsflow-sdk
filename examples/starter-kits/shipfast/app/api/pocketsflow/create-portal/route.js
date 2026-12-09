// Replaces app/api/stripe/create-portal/route.js. ButtonAccount posts here
// and redirects to the `url` (card update, cancel, resume).
import { NextResponse } from "next/server";
import { auth } from "@/libs/next-auth"; // Supabase: see README
import { createCustomerPortal } from "@/libs/pocketsflow";

export async function POST() {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Not signed in" }, { status: 401 });
  }

  try {
    const url = await createCustomerPortal({ clientReferenceId: session.user.id });
    if (!url) {
      return NextResponse.json(
        { error: "You don't have a billing account yet. Make a purchase first." },
        { status: 400 },
      );
    }
    return NextResponse.json({ url });
  } catch (e) {
    console.error(e);
    return NextResponse.json({ error: e?.message }, { status: 500 });
  }
}
