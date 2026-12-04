import { Check, Infinity as InfinityIcon, Minus } from "lucide-react"

import type { PlanCell } from "@/lib/plan-table"

/** One plan-table cell, the same on /pricing and /upgrade. */
export function PlanCellValue({ cell }: { cell: PlanCell }) {
  switch (cell.kind) {
    case "included":
      return (
        <span
          role="img"
          aria-label="Included"
          className="inline-flex size-5 items-center justify-center rounded-full bg-live/15"
        >
          <Check className="size-3 text-live" strokeWidth={2.5} />
        </span>
      )
    case "value":
      return (
        <span className="inline-flex items-center gap-1.5 text-[15px] text-foreground tabular-nums">
          {cell.text === "Unlimited" && (
            <InfinityIcon
              aria-hidden
              className="size-4 text-muted-foreground"
              strokeWidth={1.75}
            />
          )}
          {cell.text}
        </span>
      )
    case "needs":
      return (
        <Minus
          role="img"
          aria-label={`Needs ${cell.plan}`}
          className="size-3.5 text-muted-foreground/40"
        />
      )
    case "later":
      return (
        <span className="text-[13px] text-muted-foreground">Coming soon</span>
      )
    case "loading":
      return (
        <span className="inline-block h-3.5 w-16 animate-pulse rounded bg-primary/10" />
      )
    default: {
      const _exhaustive: never = cell
      return _exhaustive
    }
  }
}
