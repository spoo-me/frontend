import { describe, expect, it } from "vitest"

import { billingSummary } from "./billing-summary"
import { formatDate } from "./format"

const until = "2027-01-15T00:00:00+00:00"
const d = formatDate(until)
const pro = {
  name: "pro" as const,
  status: "active" as const,
  until,
  founding: false,
  kind: "recurring" as const,
}

describe("billingSummary", () => {
  it("returns nothing for a free account", () => {
    expect(
      billingSummary({ ...pro, name: "free", status: null, kind: null })
    ).toBeNull()
  })

  it("monthly active renews and offers the yearly switch", () => {
    expect(billingSummary(pro)).toEqual({
      title: "Pro, monthly",
      founding: false,
      next: `Renews on ${d}`,
      yearlyAction: "Switch to yearly",
      portal: true,
    })
  })

  it("prepaid active does not renew and offers another year", () => {
    const s = billingSummary({ ...pro, kind: "prepaid", founding: true })
    expect(s?.title).toBe("Pro, yearly")
    expect(s?.founding).toBe(true)
    expect(s?.next).toBe(`Paid until ${d}, does not renew`)
    expect(s?.yearlyAction).toBe("Renew for another year")
  })

  it("a cancelled monthly term says when it ends and offers no yearly action", () => {
    const s = billingSummary({ ...pro, status: "cancel_at_period_end" })
    expect(s?.next).toBe(`Ends on ${d}, not renewing`)
    expect(s?.yearlyAction).toBeNull()
  })

  it("keeps the grace and past due wording", () => {
    expect(billingSummary({ ...pro, status: "grace" })?.next).toBe(
      `Grace until ${d}`
    )
    const pastDue = billingSummary({ ...pro, status: "past_due" })
    expect(pastDue?.next).toBe("Payment failed")
    expect(pastDue?.yearlyAction).toBeNull()
  })

  it("hides the portal once lapsed and tolerates a missing kind", () => {
    expect(billingSummary({ ...pro, status: "lapsed" })?.portal).toBe(false)
    expect(billingSummary({ ...pro, kind: null })?.title).toBe("Pro")
  })
})
