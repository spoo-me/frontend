"use client"

import * as React from "react"
import { usePathname, useRouter } from "next/navigation"
import { useQuery } from "@tanstack/react-query"
import { toast } from "sonner"

import { getPlans, type FeatureName, type LimitName } from "@/lib/api"
import {
  trackLockedFeatureUpgradeClicked,
  trackLockedFeatureViewed,
} from "@/lib/analytics"
import { LIMIT_COPY, formatLimit } from "@/lib/entitlements/copy"
import { useEntitlements, useLimit } from "@/hooks/use-entitlements"

/**
 * Every gate ends here: a submit that uses features the plan lacks, an add
 * button at its limit, an analytics range past the window. It sends the user
 * to /upgrade with what triggered it and where to come back to. At a limit no
 * plan raises, it says so and sells nothing.
 */
export type UpsellTrigger =
  | { kind: "features"; features: FeatureName[] }
  | { kind: "limit"; limit: LimitName }

const article = (noun: string) => (/^[aeiou]/.test(noun) ? "an" : "a")

export function UpsellDialog({
  trigger,
  open,
  onOpenChange,
  onBeforeCheckout,
}: {
  trigger: UpsellTrigger
  open: boolean
  onOpenChange: (open: boolean) => void
  /** Runs before leaving for /upgrade; forms stash their draft here. */
  onBeforeCheckout?: () => void
}) {
  const router = useRouter()
  const pathname = usePathname()
  const { entitlements } = useEntitlements()
  const plans = useQuery({ queryKey: ["plans"], queryFn: getPlans })
  const limit = trigger.kind === "limit" ? trigger.limit : null
  const view = useLimit(limit ?? "custom_domains_max")
  const proMax = limit
    ? plans.data?.plans.find((p) => p.name === "pro")?.limits[limit]
    : undefined
  const atMaximum =
    limit !== null &&
    (entitlements?.plan.name === "pro" ||
      (proMax !== undefined && proMax !== -1 && proMax <= view.max))
  const from = trigger.kind === "features" ? trigger.features[0] : trigger.limit

  React.useEffect(() => {
    if (!open || !from) return
    if (limit !== null && entitlements?.plan.name !== "pro" && plans.isPending)
      return
    onOpenChange(false)
    trackLockedFeatureViewed(from)
    if (atMaximum && limit) {
      const copy = LIMIT_COPY[limit]
      toast.info(
        limit === "analytics_window_days"
          ? `The plan keeps ${formatLimit(limit, view.max)} of clicks, its maximum.`
          : `Remove ${article(copy.noun)} ${copy.noun} to add another.`
      )
      return
    }
    trackLockedFeatureUpgradeClicked(from)
    onBeforeCheckout?.()
    const back = `${pathname}${window.location.search}`
    router.push(
      `/upgrade?from=${encodeURIComponent(from)}&return=${encodeURIComponent(back)}`
    )
  }, [open, plans.isPending])

  return null
}
