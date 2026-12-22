import { hasPaid, spendCredits } from "@/lib/billing";
import { currentUser } from "@/lib/session";
import { recordUse } from "@/lib/usage";

/** A paid feature: check who is asking, check they paid (or take a credit), then do the work. */
export async function POST() {
  const user = await currentUser();
  if (!user) return Response.json({ error: "Sign in first." }, { status: 401 });

  const included = await hasPaid(user.id);
  if (!included && !(await spendCredits(user.id, 1))) {
    return Response.json({ error: "This needs a paid account." }, { status: 402 });
  }

  // Your work goes here.
  await recordUse(user.id, { name: "Test run", credits: included ? 0 : 1 });
  return Response.json({ result: "Done." });
}
