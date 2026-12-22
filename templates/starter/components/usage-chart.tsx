const label = (date: string) => new Date(`${date}T12:00:00Z`).toLocaleDateString("en-US", { day: "numeric", month: "short", timeZone: "UTC" });

/** A bar per day. Drawn on the server: no chart library, no script. */
export function UsageChart({ days }: { days: Array<{ date: string; count: number }> }) {
  // Round the top up to an even number, so the middle line is a whole one.
  const top = Math.max(4, Math.ceil(Math.max(...days.map((d) => d.count)) / 2) * 2);
  return (
    <figure>
      <figcaption className="sr-only">
        {days.map((d) => `${label(d.date)}: ${d.count}`).join(", ")}
      </figcaption>
      <div aria-hidden className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-3 font-mono text-xs text-quiet">
        <div className="flex h-44 flex-col justify-between text-right leading-none">
          <span>{top}</span>
          <span>{top / 2}</span>
          <span>0</span>
        </div>
        <div className="relative h-44 py-1.5">
          <div className="absolute inset-x-0 inset-y-1.5 flex flex-col justify-between">
            {[0, 1, 2].map((line) => (
              <span key={line} className="border-t" />
            ))}
          </div>
          <div className="relative flex h-full items-end gap-1 sm:gap-2">
            {days.map((d) => (
              <span
                key={d.date}
                title={`${label(d.date)}: ${d.count}`}
                className="grow rounded-t bg-brand transition-opacity hover:opacity-75"
                style={{ height: d.count ? `${(d.count / top) * 100}%` : 0 }}
              />
            ))}
          </div>
        </div>
        <span />
        <div className="mt-2 flex justify-between">
          <span>{label(days[0].date)}</span>
          <span>{label(days[Math.floor(days.length / 2)].date)}</span>
          <span>Today</span>
        </div>
      </div>
    </figure>
  );
}
