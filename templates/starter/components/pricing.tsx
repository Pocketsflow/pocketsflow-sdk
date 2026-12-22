"use client";

import { useState } from "react";
import { Icon } from "./icons";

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
      <div className={`grid gap-4 ${count === 1 ? "" : count === 2 ? "sm:grid-cols-2" : "sm:grid-cols-2 lg:grid-cols-3"}`}>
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
              wide={count === 1}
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
  /** The only card: what it costs on the left, what is in it on the right. */
  wide?: boolean;
}) {
  return (
    <div className={`card flex flex-col gap-6 ${props.wide ? "sm:grid sm:grid-cols-2 sm:gap-10 sm:p-8" : ""}`}>
      <div className="flex flex-col">
        <h3 className="font-medium">{props.name}</h3>
        <p className="mt-1 text-sm text-quiet">{props.description}</p>
        <p className="mt-6 flex items-baseline gap-2">
          <span className="text-4xl font-semibold tracking-tight tabular-nums">{props.amount}</span>
          <span className="text-sm text-quiet">{props.note}</span>
        </p>
        {props.wide && <Buy {...props} className="mt-8" />}
      </div>
      <ul className={`space-y-2.5 text-sm ${props.wide ? "self-center sm:border-l sm:py-4 sm:pl-10" : ""}`}>
        {props.features.map((feature) => (
          <li key={feature} className="flex gap-2.5">
            <Icon name="check" className="mt-0.5 size-4 text-brand" />
            {feature}
          </li>
        ))}
      </ul>
      {!props.wide && <Buy {...props} className="mt-auto" />}
    </div>
  );
}

function Buy({ href, action, quiet, className }: { href: string; action: string; quiet?: boolean; className: string }) {
  return (
    <a href={href} className={`${className} ${quiet ? "button-quiet" : "button"}`}>
      {action}
    </a>
  );
}
