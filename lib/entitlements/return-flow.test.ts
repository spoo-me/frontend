import { beforeEach, describe, expect, it, vi } from "vitest"

import {
  clearPostUpgradeBypass,
  isFeatureGateSource,
  isPostUpgradeBypassed,
  markPostUpgradeBypass,
  paymentLanded,
  planIsPaid,
  resolvePostUpgradePath,
  safeReturnPath,
} from "./return-flow"

describe("paymentLanded", () => {
  it("waits for the version to move past the baseline", () => {
    expect(paymentLanded(3, 3)).toBe(false)
    expect(paymentLanded(3, 4)).toBe(true)
    expect(paymentLanded(3, undefined)).toBe(false)
    expect(paymentLanded(null, 4)).toBe(false)
  })
})

describe("planIsPaid", () => {
  it("counts only a Pro plan in a paid status", () => {
    expect(planIsPaid({ name: "pro", status: "active" })).toBe(true)
    expect(planIsPaid({ name: "pro", status: "cancel_at_period_end" })).toBe(
      true
    )
    expect(planIsPaid({ name: "pro", status: "grace" })).toBe(false)
    expect(planIsPaid({ name: "pro", status: "past_due" })).toBe(false)
    expect(planIsPaid({ name: "free", status: null })).toBe(false)
    expect(planIsPaid(undefined)).toBe(false)
  })
})

describe("safeReturnPath", () => {
  it("keeps dashboard paths and refuses anything else", () => {
    expect(safeReturnPath("/dashboard")).toBe("/dashboard")
    expect(safeReturnPath("/dashboard/links")).toBe("/dashboard/links")
    expect(safeReturnPath("/dashboard/links?tab=x#y")).toBe(
      "/dashboard/links?tab=x#y"
    )
    expect(safeReturnPath("/dashboard-preview")).toBe("/dashboard")
    expect(safeReturnPath("https://evil.example")).toBe("/dashboard")
    expect(safeReturnPath("//evil.example")).toBe("/dashboard")
    expect(safeReturnPath("/\\evil.example")).toBe("/dashboard")
    expect(safeReturnPath("/upgrade")).toBe("/dashboard")
    expect(safeReturnPath("https://[")).toBe("/dashboard")
    expect(safeReturnPath("http://a b")).toBe("/dashboard")
    expect(safeReturnPath(null)).toBe("/dashboard")
  })
})

describe("isFeatureGateSource", () => {
  it("recognizes feature and limit keys as gates, and ignores general entry points", () => {
    expect(isFeatureGateSource("qr_custom_logo")).toBe(true)
    expect(isFeatureGateSource("custom_meta_tags")).toBe(true)
    expect(isFeatureGateSource("geo_targeting")).toBe(true)
    expect(isFeatureGateSource("custom_domains_max")).toBe(true)
    expect(isFeatureGateSource("sidebar")).toBe(false)
    expect(isFeatureGateSource("plan")).toBe(false)
    expect(isFeatureGateSource(null)).toBe(false)
  })
})

describe("resolvePostUpgradePath", () => {
  it("routes general first-time upgrades to /upgrade/welcome", () => {
    expect(
      resolvePostUpgradePath({
        returnTo: "/dashboard",
        from: null,
        hasDraft: false,
        proOnboardedAt: null,
      })
    ).toBe("/upgrade/welcome")

    expect(
      resolvePostUpgradePath({
        returnTo: "/dashboard",
        from: "sidebar",
        hasDraft: false,
        proOnboardedAt: null,
      })
    ).toBe("/upgrade/welcome")

    expect(
      resolvePostUpgradePath({
        returnTo: "/dashboard",
        from: "plan",
        hasDraft: false,
        proOnboardedAt: null,
      })
    ).toBe("/upgrade/welcome")
  })

  it("carries a custom return path into /upgrade/welcome on general upgrades", () => {
    expect(
      resolvePostUpgradePath({
        returnTo: "/dashboard/settings",
        from: "sidebar",
        hasDraft: false,
        proOnboardedAt: null,
      })
    ).toBe("/upgrade/welcome?return=%2Fdashboard%2Fsettings")
  })

  it("returns straight to the target page when upgraded from a locked feature or limit gate", () => {
    expect(
      resolvePostUpgradePath({
        returnTo: "/dashboard/links",
        from: "qr_custom_logo",
        hasDraft: false,
        proOnboardedAt: null,
      })
    ).toBe("/dashboard/links")

    expect(
      resolvePostUpgradePath({
        returnTo: "/dashboard/domains",
        from: "custom_domains_max",
        hasDraft: false,
        proOnboardedAt: null,
      })
    ).toBe("/dashboard/domains")
  })

  it("returns straight to the target page when a form draft is stashed", () => {
    expect(
      resolvePostUpgradePath({
        returnTo: "/dashboard",
        from: null,
        hasDraft: true,
        proOnboardedAt: null,
      })
    ).toBe("/dashboard")

    expect(
      resolvePostUpgradePath({
        returnTo: "/dashboard/links",
        from: "custom_meta_tags",
        hasDraft: true,
        proOnboardedAt: null,
      })
    ).toBe("/dashboard/links")
  })

  it("skips /upgrade/welcome when Pro onboarding is already complete", () => {
    expect(
      resolvePostUpgradePath({
        returnTo: "/dashboard/analytics",
        from: null,
        hasDraft: false,
        proOnboardedAt: "2026-11-01T00:00:00Z",
      })
    ).toBe("/dashboard/analytics")

    expect(
      resolvePostUpgradePath({
        returnTo: "https://evil.example",
        from: null,
        hasDraft: false,
        proOnboardedAt: "2026-11-01T00:00:00Z",
      })
    ).toBe("/dashboard")
  })
})

describe("post-upgrade bypass storage", () => {
  beforeEach(() => {
    const store = new Map<string, string>()
    vi.stubGlobal("window", {
      sessionStorage: {
        getItem: (k: string) => store.get(k) ?? null,
        setItem: (k: string, v: string) => void store.set(k, v),
        removeItem: (k: string) => void store.delete(k),
      },
    })
  })

  it("defaults to false, records bypass, and clears cleanly", () => {
    expect(isPostUpgradeBypassed()).toBe(false)
    markPostUpgradeBypass()
    expect(isPostUpgradeBypassed()).toBe(true)
    clearPostUpgradeBypass()
    expect(isPostUpgradeBypassed()).toBe(false)
  })

  it("fails closed when sessionStorage throws", () => {
    vi.stubGlobal("window", {
      sessionStorage: {
        getItem: () => {
          throw new Error("blocked")
        },
        setItem: () => {
          throw new Error("blocked")
        },
        removeItem: () => {
          throw new Error("blocked")
        },
      },
    })
    expect(() => markPostUpgradeBypass()).not.toThrow()
    expect(isPostUpgradeBypassed()).toBe(false)
    expect(() => clearPostUpgradeBypass()).not.toThrow()
  })
})
