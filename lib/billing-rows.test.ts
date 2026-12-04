import { describe, expect, it } from "vitest"

import type { BillingSummaryData } from "@/lib/api"
import { billingView, formatMoney, invoiceStatusWord } from "./billing-rows"
import { formatDate } from "./format"

const until = "2027-01-03T00:00:00+00:00"
const d = formatDate(until)
const now = new Date("2026-12-03T00:00:00Z")

const plan = {
  name: "pro" as const,
  status: "active" as const,
  until,
  founding: true,
  kind: "recurring" as const,
}
const data: BillingSummaryData = {
  kind: "recurring",
  status: "active",
  price: { amount: 900, currency: "USD", interval: "month" },
  next_payment: { amount: 900, currency: "USD", date: until },
  payment_method: { kind: "card", label: "Visa ending 4242" },
  cancel_scheduled_for: null,
  update_payment_method_url: "https://pay.example/update",
  refund_eligible_until: "2026-12-12T00:00:00Z",
}

function pro(v: ReturnType<typeof billingView>) {
  if (v.kind !== "pro") throw new Error(`expected pro, got ${v.kind}`)
  return v
}

describe("formatMoney", () => {
  it("formats minor units and drops zero cents only when asked", () => {
    expect(formatMoney(900, "USD")).toBe("US$9")
    expect(formatMoney(900, "USD", { fixed: true })).toBe("US$9.00")
    expect(formatMoney(950, "USD")).toBe("US$9.50")
    expect(formatMoney(9000, "USD")).toBe("US$90")
  })

  it("respects currencies without cents", () => {
    expect(formatMoney(900, "JPY")).toBe("JP¥900")
  })
})

describe("invoiceStatusWord", () => {
  it("names every status", () => {
    expect(invoiceStatusWord("refunded")).toBe("Refunded")
    expect(invoiceStatusWord("paid")).toBe("Paid")
  })
})

describe("billingView", () => {
  it("free has no rows", () => {
    expect(
      billingView({ ...plan, name: "free", status: null, kind: null }, data)
    ).toEqual({ kind: "free" })
  })

  it("lapsed is one row even when effective plan name is free", () => {
    expect(
      billingView({ ...plan, name: "free", status: "lapsed" }, data)
    ).toEqual({
      kind: "lapsed",
      title: "Pro ended",
    })
  })

  it("recurring active shows price, next payment, card, cancel and refund", () => {
    const v = pro(billingView(plan, data, now))
    expect(v.title).toBe("Pro, monthly")
    expect(v.founding).toBe(true)
    expect(v.detail).toBe(`US$9 a month · Renews on ${d}`)
    expect(v.nextPayment).toBe(`US$9.00 on ${d}`)
    expect(v.paymentMethod).toEqual({
      label: "Visa ending 4242",
      updateUrl: "https://pay.example/update",
    })
    expect(v.yearlyAction).toBe("Switch to yearly")
    expect(v.cancel).toEqual({ until: d })
    expect(v.resume).toBe(false)
    expect(v.refund).toBe(true)
  })

  it("hides the refund row once the window has passed", () => {
    const late = { ...data, refund_eligible_until: "2026-12-01T00:00:00Z" }
    expect(pro(billingView(plan, late, now)).refund).toBe(false)
    expect(
      pro(billingView(plan, { ...data, refund_eligible_until: null }, now))
        .refund
    ).toBe(false)
  })

  it("a scheduled cancellation swaps cancel for undo and stops payments", () => {
    const v = pro(
      billingView(
        { ...plan, status: "cancel_at_period_end" },
        {
          ...data,
          status: "cancel_at_period_end",
          cancel_scheduled_for: until,
        },
        now
      )
    )
    expect(v.nextPayment).toBe("No further payments.")
    expect(v.cancel).toBeNull()
    expect(v.resume).toBe(true)
    expect(v.yearlyAction).toBeNull()
    expect(v.detail).toBe(`US$9 a month · Ends on ${d}, not renewing`)
  })

  it("prepaid has nothing due, no card and no cancel", () => {
    const v = pro(
      billingView(
        { ...plan, kind: "prepaid" },
        {
          ...data,
          kind: "prepaid",
          price: { amount: 9000, currency: "USD", interval: "year" },
          next_payment: null,
          payment_method: null,
          update_payment_method_url: null,
        },
        now
      )
    )
    expect(v.title).toBe("Pro, yearly")
    expect(v.detail).toBe(`US$90 a year · Paid until ${d}, does not renew`)
    expect(v.nextPayment).toBe(`Nothing is due. Your year ends ${d}.`)
    expect(v.paymentMethod).toBeNull()
    expect(v.cancel).toBeNull()
    expect(v.yearlyAction).toBe("Renew for another year")
  })

  it("past_due keeps the failure wording and offers the card update", () => {
    const v = pro(
      billingView(
        { ...plan, status: "past_due" },
        { ...data, status: "past_due", next_payment: null },
        now
      )
    )
    expect(v.detail).toBe("US$9 a month · Payment failed")
    expect(v.nextPayment).toBeNull()
    expect(v.paymentMethod?.updateUrl).toBe("https://pay.example/update")
    expect(v.updateViaPortal).toBe(false)
    expect(v.cancel).toBeNull()
    expect(v.yearlyAction).toBeNull()
  })

  it("past_due without a hosted link falls back to the portal", () => {
    const v = pro(
      billingView(
        { ...plan, status: "past_due" },
        { ...data, update_payment_method_url: null },
        now
      )
    )
    expect(v.updateViaPortal).toBe(true)
  })

  it("grace offers a renewal and no cancel", () => {
    const v = pro(
      billingView(
        { ...plan, status: "grace" },
        { ...data, status: "grace", next_payment: null },
        now
      )
    )
    expect(v.detail).toBe(`US$9 a month · Grace until ${d}`)
    expect(v.renew).toBe(true)
    expect(v.cancel).toBeNull()
  })
})
