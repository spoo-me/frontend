import type { PlanBlock } from "@/lib/api"
import { formatDate } from "@/lib/format"

export const YEARLY_HREF =
  "/upgrade?from=plan&return=/dashboard/settings&cadence=year"

export type BillingSummary = {
  title: string
  founding: boolean
  next: string | null
  yearlyAction: "Switch to yearly" | "Renew for another year" | null
  portal: boolean
}

/** Pure: what the settings billing block shows and offers for a plan block. */
export function billingSummary(
  plan: Pick<PlanBlock, "name" | "status" | "until" | "founding" | "kind">
): BillingSummary | null {
  if (plan.name !== "pro") return null
  const { status, until, kind } = plan
  const date = until ? formatDate(until) : null
  const cadence =
    kind === "recurring" ? ", monthly" : kind === "prepaid" ? ", yearly" : ""

  let next: string | null = null
  if (status === "past_due") next = "Payment failed"
  else if (status === "grace" && date) next = `Grace until ${date}`
  else if (status === "active" && date)
    next =
      kind === "prepaid"
        ? `Paid until ${date}, does not renew`
        : `Renews on ${date}`
  else if (status === "cancel_at_period_end" && date)
    next = `Ends on ${date}, not renewing`

  const active = status === "active"
  return {
    title: `Pro${cadence}`,
    founding: plan.founding,
    next,
    yearlyAction:
      active && kind === "recurring"
        ? "Switch to yearly"
        : active && kind === "prepaid"
          ? "Renew for another year"
          : null,
    portal: status !== "lapsed",
  }
}
