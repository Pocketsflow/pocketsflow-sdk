import Link from "next/link";
import { Logo } from "@/components/logo";
import { Pricing } from "@/components/pricing";
import { catalog, money } from "@/lib/catalog";
import { offers, sellsCredits, sellsPlans } from "@/lib/offers";
import { currentUser } from "@/lib/session";

// Your landing page. Change the words here, and the name and headline in pocketsflow.json.
const FEATURES = [
  { title: "Ready in a minute", text: "Make an account and start. Nothing to install and no card needed to look around." },
  { title: "Built for real work", text: "Fast, simple and out of your way. Change these three points to what makes your app worth paying for." },
  { title: "Yours to control", text: "See your plan, your payments and your receipts in one place. Change or cancel them yourself." },
];

const QUESTIONS = [
  { q: "How do I pay?", a: "By card, or with the payment methods used in your country. You see the full price before you pay." },
  ...(sellsPlans ? [{ q: "Can I cancel?", a: "Any time, from the Billing page. You keep access until the end of what you paid for." }] : []),
  ...(sellsCredits ? [{ q: "What is a credit?", a: "One credit pays for one use. They are added to your account right after you pay." }] : []),
  { q: "Who do I write to?", a: "Reply to your receipt and a person answers." },
];

export default async function Landing() {
  const user = await currentUser();
  return (
    <div className="mx-auto max-w-5xl px-5 sm:px-8">
      <header className="flex h-16 items-center justify-between">
        <Logo />
        <nav className="flex items-center gap-1 text-sm sm:gap-2">
          <a href="#pricing" className="hidden px-3 py-2 text-quiet hover:text-text sm:block">
            Pricing
          </a>
          {user ? (
            <Link href="/dashboard" className="button">
              Open the app
            </Link>
          ) : (
            <>
              <Link href="/sign-in" className="px-3 py-2 text-quiet hover:text-text">
                Sign in
              </Link>
              <Link href="/sign-up" className="button">
                Get started
              </Link>
            </>
          )}
        </nav>
      </header>

      <main>
        <section className="pt-20 pb-16 sm:pt-28">
          <h1 className="max-w-3xl text-4xl leading-[1.05] font-semibold sm:text-6xl">{catalog.tagline}</h1>
          <p className="mt-6 max-w-xl text-lg leading-relaxed text-quiet">
            {catalog.name} takes care of it, so you can get back to the part you like. Set up in a minute.
          </p>
          <div className="mt-8 flex flex-wrap gap-3">
            <Link href={user ? "/dashboard" : "/sign-up"} className="button h-11 px-5">
              {user ? "Open the app" : "Get started"}
            </Link>
            <a href="#pricing" className="button-quiet h-11 px-5">
              See pricing
            </a>
          </div>
        </section>

        <AppPreview />

        <section className="grid gap-10 py-20 sm:grid-cols-3 sm:gap-8">
          {FEATURES.map((feature) => (
            <div key={feature.title} className="border-t pt-5">
              <h2 className="font-medium tracking-tight">{feature.title}</h2>
              <p className="mt-2 text-sm leading-relaxed text-quiet">{feature.text}</p>
            </div>
          ))}
        </section>

        <section id="pricing" className="scroll-mt-8 border-t py-20">
          <h2 className="mb-8 text-3xl font-semibold">Pricing</h2>
          <Pricing offers={offers()} free={sellsPlans ? money(0) : undefined} />
        </section>

        <section className="grid gap-8 border-t py-20 sm:grid-cols-3">
          <h2 className="text-3xl font-semibold">Questions</h2>
          <div className="sm:col-span-2">
            {QUESTIONS.map(({ q, a }) => (
              <details key={q} className="group border-b py-4 first:pt-0">
                <summary className="flex list-none items-center justify-between gap-4 font-medium">
                  {q}
                  <span aria-hidden className="text-quiet transition-transform group-open:rotate-45">
                    +
                  </span>
                </summary>
                <p className="mt-3 max-w-xl text-sm leading-relaxed text-quiet">{a}</p>
              </details>
            ))}
          </div>
        </section>
      </main>

      <footer className="flex flex-wrap items-center justify-between gap-4 border-t py-8 text-sm text-quiet">
        <span>
          © {new Date().getFullYear()} {catalog.name}
        </span>
        <Link href="/sign-in" className="hover:text-text">
          Sign in
        </Link>
      </footer>
    </div>
  );
}

/** A sketch of the app. Swap it for a real screenshot when you have one. */
function AppPreview() {
  const rows = ["Monday report", "Client notes", "Launch checklist", "Week 42"];
  return (
    <div aria-hidden className="overflow-hidden rounded-xl border bg-panel">
      <div className="flex h-10 items-center gap-1.5 border-b px-4">
        {[0, 1, 2].map((dot) => (
          <span key={dot} className="size-2.5 rounded-full bg-line" />
        ))}
      </div>
      <div className="grid gap-4 p-5 sm:grid-cols-[1fr_260px] sm:p-8">
        <div className="card p-0">
          {rows.map((row, i) => (
            <div key={row} className="flex items-center justify-between gap-4 border-b px-5 py-4 text-sm last:border-0">
              <span className="font-medium">{row}</span>
              <span className="flex items-center gap-3">
                <span className="hidden h-1.5 w-28 overflow-hidden rounded-full bg-line sm:block">
                  <span className="block h-full rounded-full bg-brand" style={{ width: `${[100, 100, 64, 20][i]}%` }} />
                </span>
                <span className="w-14 text-right font-mono text-xs text-quiet">{["Done", "Done", "64%", "20%"][i]}</span>
              </span>
            </div>
          ))}
        </div>
        <div className="card flex flex-col justify-between gap-8">
          <div>
            <p className="text-sm text-quiet">{sellsCredits ? "Credits left" : "Your plan"}</p>
            <p className="mt-1 font-mono text-2xl font-medium">{sellsCredits ? "482" : (catalog.products[0]?.name ?? "Pro")}</p>
          </div>
          <span className="button w-full">{sellsCredits ? "Buy credits" : "New report"}</span>
        </div>
      </div>
    </div>
  );
}
