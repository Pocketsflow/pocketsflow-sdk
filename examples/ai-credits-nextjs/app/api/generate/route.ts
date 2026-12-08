import { spendCredits, balanceOf } from "@/lib/ledger";
import { currentUser } from "@/lib/session";

const COST = 10; // credits per generation

/** Your paid feature: spend credits, then do the work. */
export async function POST() {
  const user = await currentUser();
  if (!spendCredits(user.id, COST)) {
    return Response.json(
      { error: "Not enough credits", balance: balanceOf(user.id) },
      { status: 402 },
    );
  }
  // ... call your model here ...
  return Response.json({ result: "Your generated thing", balance: balanceOf(user.id) });
}
