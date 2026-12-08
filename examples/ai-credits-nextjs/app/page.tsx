import { balanceOf } from "@/lib/ledger";
import { PACKS } from "@/lib/packs";
import { peekUserId } from "@/lib/session";
import { Actions } from "./actions";

export const dynamic = "force-dynamic";

export default async function Home({ searchParams }: { searchParams: Promise<{ paid?: string }> }) {
  const userId = await peekUserId();
  const balance = userId ? balanceOf(userId) : 0;
  const { paid } = await searchParams;

  return (
    <main>
      <h1>AI credits example</h1>
      {paid && <p>Payment received. Credits land as soon as the webhook arrives.</p>}
      <p>
        Balance: <strong data-testid="balance">{balance}</strong> credits
      </p>
      {PACKS.length === 0 ? (
        <p>No packs yet. Run <code>npm run setup</code> to create them.</p>
      ) : (
        <Actions packs={PACKS} />
      )}
    </main>
  );
}
