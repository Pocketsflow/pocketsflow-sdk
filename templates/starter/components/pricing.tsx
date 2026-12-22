"use client";

import { useState } from "react";

export type Offer = {
  key: string;
  name: string;
  description: string;
  features: string[];
  /** What each choice costs, already formatted. */
  prices: Partial<Record<"monthly" | "yearly" | "once", { amount: string; note: string }>>;
  action: string;
};

export function Pricing({ offers, free }: { offers: Offer[]; free?: string }) {
  const both = offers.some((o) => o.prices.monthly && o.prices.yearly);
  const [every, setEvery] = useState<"monthly" | "yearly">("monthly");
  const count = offers.length + (free ? 1 : 0);

  return (
    <div>
      {both && (
        <div role="group" aria-label="Billing" className="mb-6 inline-flex rounded-lg border p-1 text-sm">
          {(["monthly", "yearly"] as const).map((choice) => (
            <button
              key={choice}
              type="button"
              aria-pressed={every === choice}
              onClick={() => setEvery(choice)}
              className="rounded-md px-3 py-1.5 font-medium text-quiet capitalize aria-pressed:bg-brand aria-pressed:text-on-brand"
            >
              {choice}
            </button>
          ))}
        </div>
      )}
      <div className={`grid gap-4 ${count === 1 ? "max-w-sm" : count === 2 ? "max-w-3xl sm:grid-cols-2" : "sm:grid-cols-2 lg:grid-cols-3"}`}>
        {free && (
          <Card
            name="Free"
            description="Look around first."
            amount={free}
            note="forever"
            features={["Your own account", "Upgrade when you need more"]}
            href="/sign-up"
            action="Start free"
            quiet
          />
        )}
        {offers.map((offer) => {
          const picked = offer.prices[every] ? every : (Object.keys(offer.prices)[0] as "monthly" | "yearly" | "once");
          const price = offer.prices[picked];
          if (!price) return null;
          return (
            <Card
              key={offer.key}
              name={offer.name}
              description={offer.description}
              amount={price.amount}
              note={price.note}
              features={offer.features}
              // A plain link: the route sends signed-out visitors to sign up first.
              href={`/checkout/${offer.key}${picked === "once" ? "" : `?every=${picked}`}`}
              action={offer.action}
            />
          );
        })}
      </div>
    </div>
  );
}

function Card(props: {
  name: string;
  description: string;
  amount: string;
  note: string;
  features: string[];
  href: string;
  action: string;
  quiet?: boolean;
}) {
  return (
    <div className="card flex flex-col">
      <h3 className="font-medium">{props.name}</h3>
      <p className="mt-1 text-sm text-quiet">{props.description}</p>
      <p className="mt-6 flex items-baseline gap-2">
        <span className="font-mono text-3xl font-medium tracking-tight">{props.amount}</span>
        <span className="text-sm text-quiet">{props.note}</span>
      </p>
      <ul className="mt-6 mb-8 space-y-2.5 text-sm">
        {props.features.map((feature) => (
          <li key={feature} className="flex gap-2.5">
            <svg aria-hidden viewBox="0 0 16 16" className="mt-0.5 size-4 shrink-0" fill="none" stroke="currentColor" strokeWidth="1.5">
              <path d="m3.5 8.5 3 3 6-7" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
            {feature}
          </li>
        ))}
      </ul>
      <a href={props.href} className={`mt-auto ${props.quiet ? "button-quiet" : "button"}`}>
        {props.action}
      </a>
    </div>
  );
}
