import { activeSubscriptionOf } from "@/lib/subscriptions";
import { currentUser } from "@/lib/session";

/** A paid feature: only users with an active subscription get through. */
export async function POST() {
  const user = await currentUser();
  const sub = activeSubscriptionOf(user.id);
  if (!sub?.active) {
    return Response.json({ error: "This feature needs the Pro plan" }, { status: 403 });
  }
  return Response.json({ result: "Pro feature output" });
}
