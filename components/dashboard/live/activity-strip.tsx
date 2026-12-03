"use client"

import * as React from "react"

const SECONDS = 60

/** Clicks per second over the last minute, inline in the toolbar. */
export function ActivityStrip({ arrivals }: { arrivals: number[] }) {
  const [now, setNow] = React.useState(() => Date.now())
  React.useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 1_000)
    return () => clearInterval(id)
  }, [])

  const buckets = new Array<number>(SECONDS).fill(0)
  for (const t of arrivals) {
    const age = Math.floor((now - t) / 1_000)
    if (age >= 0 && age < SECONDS) buckets[SECONDS - 1 - age] += 1
  }
  const total = buckets.reduce((a, b) => a + b, 0)
  const peak = Math.max(3, ...buckets)

  return (
    <div className="flex items-center gap-3">
      <span className="text-[13px] text-muted-foreground">
        <span className="font-mono text-foreground tabular-nums">{total}</span>{" "}
        {total === 1 ? "click" : "clicks"} in the last minute
      </span>
      <div aria-hidden className="flex h-5 w-[180px] items-end gap-px">
        {buckets.map((n, i) => (
          <span
            key={i}
            className="flex-1 rounded-t-[1px] bg-foreground/25 transition-[height] duration-300 ease-out"
            style={{ height: n ? `${Math.max(20, (n / peak) * 100)}%` : 0 }}
          />
        ))}
      </div>
    </div>
  )
}
