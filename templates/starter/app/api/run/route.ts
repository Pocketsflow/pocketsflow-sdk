import { hasPaid, spendCredits } from "@/lib/billing";
import { currentUser } from "@/lib/session";

/** A paid feature: check who is asking, check they paid (or take a credit), then do the work. */
export async function POST() {
  const user = await currentUser();
  if (!user) return Response.json({ error: "Sign in first." }, { status: 401 });

  if (!(await hasPaid(user.id)) && !(await spendCredits(user.id, 1))) {
    return Response.json({ error: "This needs a paid account." }, { status: 402 });
  }

  // Your work goes here.
  return Response.json({ result: `Done at ${new Date().toLocaleTimeString("en-US")}.` });
}
