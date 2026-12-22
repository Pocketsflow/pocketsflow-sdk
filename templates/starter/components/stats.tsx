import type { ReactNode } from "react";

/** One card, split into cells. */
export function Stats({ children }: { children: ReactNode }) {
  return <dl className="grid divide-y rounded-xl border sm:auto-cols-fr sm:grid-flow-col sm:divide-x sm:divide-y-0">{children}</dl>;
}

export function Stat({ name, value, badge, children }: { name: string; value: string; badge?: ReactNode; children?: ReactNode }) {
  return (
    <div className="flex min-w-0 flex-col gap-1.5 p-5">
      <dt className="flex h-6 items-center justify-between gap-2 text-sm text-quiet">
        {name}
        {badge}
      </dt>
      <dd className="truncate text-2xl font-semibold tracking-tight tabular-nums">{value}</dd>
      {children && <dd className="text-sm text-quiet">{children}</dd>}
    </div>
  );
}
