import Link from "next/link";
import { AppNav } from "@/components/app-nav";
import { Logo } from "@/components/logo";
import { SignOut } from "@/components/sign-out";
import { billingFor } from "@/lib/billing";
import { findProduct } from "@/lib/catalog";
import { sellsCredits } from "@/lib/offers";
import { currentUser } from "@/lib/session";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const user = await currentUser();
  if (!user) return children; // the page sends them to sign in
  const { subscription, paid, credits } = await billingFor(user.id);
  const plan = subscription ? findProduct(subscription.product)?.name : undefined;

  return (
    <div className="lg:grid lg:min-h-dvh lg:grid-cols-[248px_minmax(0,1fr)]">
      <aside className="border-b bg-panel lg:sticky lg:top-0 lg:flex lg:h-dvh lg:flex-col lg:border-r lg:border-b-0">
        <div className="flex h-16 items-center justify-between px-5">
          <Logo href="/dashboard" />
          <div className="lg:hidden">
            <SignOut />
          </div>
        </div>
        <div className="px-2 pb-2 lg:grow lg:px-3 lg:pt-2">
          <AppNav />
        </div>
        <div className="hidden lg:block">
          {!paid && (
            <div className="mx-3 mb-3 rounded-xl border bg-page p-4 text-sm">
              <p className="font-medium">{sellsCredits ? `${credits.toLocaleString("en-US")} credits left` : "You're on Free"}</p>
              <p className="mt-1 leading-relaxed text-quiet">{sellsCredits ? "Get more whenever you need them." : "Upgrade to use everything."}</p>
              <Link href="/billing" className="button mt-3 h-9 w-full">
                {sellsCredits ? "Buy credits" : "Upgrade"}
              </Link>
            </div>
          )}
          <div className="flex items-center gap-3 border-t p-3 pl-4">
            <span aria-hidden className="grid size-8 shrink-0 place-items-center rounded-full border bg-page text-xs font-semibold">
              {[...(user.name || user.email)][0]?.toUpperCase()}
            </span>
            <span className="min-w-0 grow text-sm leading-tight">
              <span className="block truncate font-medium">{user.name || user.email}</span>
              <span className="block truncate text-quiet">{plan ?? (paid ? "Lifetime" : "Free")}</span>
            </span>
            <SignOut />
          </div>
        </div>
      </aside>
      <main className="min-w-0 px-5 py-8 sm:px-10 sm:py-10">
        <div className="mx-auto max-w-5xl">{children}</div>
      </main>
    </div>
  );
}
