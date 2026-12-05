import { FEATURE_COPY } from "@/lib/entitlements/copy"
import { describe, expect, it } from "vitest"

import { MOCK_PLAN_DEFAULTS } from "./entitlements/keys"
import {
  buildPlanGroups,
  foundingIsOpen,
  foundingRemaining,
  yearlySavingPercent,
} from "./plan-table"

const plans = [
  { name: "free" as const, ...MOCK_PLAN_DEFAULTS.free },
  { name: "pro" as const, ...MOCK_PLAN_DEFAULTS.pro },
]

function row(label: string) {
  const found = buildPlanGroups(plans)
    .flatMap((g) => g.rows)
    .find((r) => r.label === label)
  if (!found) throw new Error(`no row ${label}`)
  return found
}

describe("buildPlanGroups", () => {
  it("phrases every number from the plans response", () => {
    expect(row("Custom domains").cells).toEqual({
      free: { kind: "needs", plan: "Pro" },
      pro: { kind: "value", text: "5" },
      business: { kind: "value", text: "5" },
    })
    expect(row("Analytics history").cells.free).toEqual({
      kind: "value",
      text: "90 days",
    })
    expect(row("Analytics history").cells.pro).toEqual({
      kind: "value",
      text: "2 years",
    })
    expect(row("Webhook endpoints").cells.free).toEqual({
      kind: "value",
      text: "1",
    })
    expect(row("Links per bulk action").cells.pro).toEqual({
      kind: "value",
      text: "1,000",
    })
    expect(row("API rate limit").cells.pro).toEqual({
      kind: "value",
      text: "5x",
    })
  })

  it("names the plan a missing feature needs and never leaves a dash", () => {
    expect(row("Geo targeting").cells.free).toEqual({
      kind: "needs",
      plan: "Pro",
    })
    expect(row("Geo targeting").cells.pro).toEqual({ kind: "included" })
    expect(row("Branded QR codes").cells).toEqual({
      free: { kind: "needs", plan: "Pro" },
      pro: { kind: "included" },
      business: { kind: "included" },
    })
    expect(row("Team seats").cells).toEqual({
      free: { kind: "needs", plan: "Business" },
      pro: { kind: "needs", plan: "Business" },
      business: { kind: "later" },
    })
  })

  it("never lists a feature that is not built yet", () => {
    const labels = buildPlanGroups(plans)
      .flatMap((g) => g.rows)
      .map((r) => r.label)
    for (const key of [
      "viral_full_tracking",
      "domain_polish",
      "live_click_stream",
      "analytics_extra_views",
    ] as const)
      expect(labels).not.toContain(FEATURE_COPY[key].title)
  })

  it("marks plan-dependent cells as loading until the plans arrive", () => {
    const rows = buildPlanGroups(undefined).flatMap((g) => g.rows)
    const domains = rows.find((r) => r.label === "Custom domains")
    expect(domains?.cells.pro.kind).toBe("loading")
    expect(rows.find((r) => r.label === "Links and clicks")?.cells.pro).toEqual(
      {
        kind: "value",
        text: "Unlimited",
      }
    )
  })
})

describe("yearlySavingPercent", () => {
  it("compares the year price to twelve months", () => {
    expect(
      yearlySavingPercent({
        monthly: { amount: 15, currency: "USD" },
        year: { amount: 144, currency: "USD" },
      })
    ).toBe(20)
    expect(
      yearlySavingPercent({ monthly: { amount: 15, currency: "USD" } })
    ).toBeNull()
    expect(yearlySavingPercent(undefined)).toBeNull()
  })
})

describe("founding window", () => {
  const now = Date.parse("2026-09-05T00:00:00Z")
  const base = {
    monthly: { amount: 9, currency: "USD" },
    year: { amount: 90, currency: "USD" },
    seats_total: 100,
  }
  it("is open only with seats and time left", () => {
    const until = "2026-11-05T00:00:00Z"
    expect(foundingIsOpen({ ...base, seats_left: 3, until }, now)).toBe(true)
    expect(foundingIsOpen({ ...base, seats_left: 0, until }, now)).toBe(false)
    expect(foundingIsOpen({ ...base, seats_left: null, until }, now)).toBe(
      false
    )
    expect(
      foundingIsOpen(
        { ...base, seats_left: 3, until: "2026-09-04T00:00:00Z" },
        now
      )
    ).toBe(false)
    expect(foundingIsOpen(null, now)).toBe(false)
  })

  it("says what is left in seats, or in days", () => {
    const until = "2026-09-08T12:00:00Z"
    expect(foundingRemaining({ ...base, seats_left: 37, until }, now)).toBe(
      "37 of 100 seats left"
    )
    expect(foundingRemaining({ ...base, seats_left: null, until }, now)).toBe(
      "4 days left"
    )
  })
})
