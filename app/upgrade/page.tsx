"use client"

import * as React from "react"
import { useSearchParams } from "next/navigation"
import { useQuery } from "@tanstack/react-query"
import { LoaderCircle } from "lucide-react"
import { toast } from "sonner"

import { createCheckout, getPlans, SpooApiError, type Cadence } from "@/lib/api"
import {
  trackPlanCtaClicked,
  trackPricingViewed,
  trackUpgradeStarted,
} from "@/lib/analytics"
import {
  COMPARISON_LIMITS,
  FEATURE_COPY,
  LIMIT_COPY,
} from "@/lib/entitlements/copy"
import { isFeatureName, isLimitName } from "@/lib/entitlements/keys"
import { safeReturnPath, stashVersion } from "@/lib/entitlements/return-flow"
import { useEntitlements } from "@/hooks/use-entitlements"
import { Button } from "@/components/ui/button"
import { PlanTable } from "@/components/plan/plan-table"
import { PortalButton } from "@/components/plan/plan-banner"

/**
 * The upgrade page: the same plan table as /pricing, fed by GET
 * /api/v1/plans (the table the backend enforces), with the account's own
 * state in the headers and one checkout button that asks the server for a
 * checkout link and follows it.
 */
function UpgradePageContent() {
  const params = useSearchParams()
  const rawFrom = params.get("from")
  const from =
    rawFrom && /^[a-z][a-z0-9_]{0,63}$/.test(rawFrom) ? rawFrom : null
  const returnTo = safeReturnPath(params.get("return"))
  const { entitlements, settled } = useEntitlements()
  const plans = useQuery({ queryKey: ["plans"], queryFn: getPlans })
  const [picked, setPicked] = React.useState<Cadence>(
    params.get("cadence") === "monthly" ? "monthly" : "year"
  )
  const [busy, setBusy] = React.useState(false)

  React.useEffect(() => {
    trackPricingViewed("upgrade")
  }, [])

  // In grace the account is still Pro, and this page is where it renews.
  const isPro =
    entitlements?.plan.name === "pro" && entitlements.plan.status !== "grace"
  const isFree = entitlements?.plan.name === "free"
  const kind = entitlements?.plan.kind
  const status = entitlements?.plan.status
  const yearOnly =
    isPro &&
    (kind === "recurring" || kind === "prepaid") &&
    (status === "active" || status === "cancel_at_period_end")
  const cadence: Cadence = yearOnly ? "year" : picked
  const setCadence = (next: Cadence) => {
    if (!yearOnly) setPicked(next)
  }

  async function checkout() {
    if (busy || !settled) return
    setBusy(true)
    trackPlanCtaClicked("pro", cadence)
    try {
      stashVersion(entitlements?.version)
      const { url } = await createCheckout({
        cadence,
        ...(from ? { from } : {}),
        return: returnTo,
      })
      trackUpgradeStarted(cadence, from ?? undefined)
      window.location.assign(url)
    } catch (err) {
      toast.error(
        err instanceof SpooApiError
          ? err.message
          : "Couldn't start the checkout. Try again in a moment."
      )
      setBusy(false)
    }
  }

  const fromCopy = isFeatureName(from)
    ? {
        heading: `${FEATURE_COPY[from].title} is part of Pro`,
        blurb: FEATURE_COPY[from].blurb,
      }
    : isLimitName(from) && COMPARISON_LIMITS.includes(from)
      ? {
          heading: "Room for more on Pro",
          blurb: `${LIMIT_COPY[from].atLimit} Pro raises it.`,
        }
      : null

  return (
    <div className="mx-auto w-full max-w-6xl pb-8">
      <PlanTable
        title={
          <>
            <span className="label-mono text-muted-foreground/60">Plan</span>
            <h1 className="mt-2 font-semibold text-foreground text-xl tracking-tight">
              {fromCopy ? fromCopy.heading : "Upgrade to Pro"}
            </h1>
          </>
        }
        subtitle={
          fromCopy
            ? fromCopy.blurb
            : "Free covers every link and every click. Pro adds the parts that carry your brand."
        }
        plans={plans.data}
        loading={plans.isPending}
        cadence={cadence}
        onCadence={setCadence}
        freeAction={
          <Button variant="outline" disabled className="w-full">
            {isFree ? "Current plan" : "Included in Pro"}
          </Button>
        }
        proNote={
          isPro
            ? entitlements?.plan.founding
              ? "your plan, founding price"
              : "your plan"
            : undefined
        }
        proAction={
          yearOnly ? (
            <div className="flex flex-col gap-3">
              <Button
                className="w-full"
                disabled={busy || !settled || !plans.data?.prices.year}
                onClick={checkout}
              >
                {busy && <LoaderCircle className="size-3.5 animate-spin" />}
                Pay for a year
              </Button>
              <p className="text-[13px] text-muted-foreground">
                {kind === "recurring" && status === "active"
                  ? "Starts when this month ends. Your monthly subscription is cancelled then."
                  : kind === "recurring"
                    ? "Starts when this month ends."
                    : "Starts when your current term ends."}
              </p>
              <PortalButton>Manage billing</PortalButton>
            </div>
          ) : isPro ? (
            <PortalButton>Manage billing</PortalButton>
          ) : (
            <Button
              className="w-full"
              disabled={busy || !settled || !plans.data?.prices[cadence]}
              onClick={checkout}
            >
              {busy && <LoaderCircle className="size-3.5 animate-spin" />}
              Continue to payment
            </Button>
          )
        }
      />
      <p className="mt-6 text-center text-[13px] text-muted-foreground lg:hidden">
        14-day refund on every payment.
      </p>
    </div>
  )
}

export default function UpgradePage() {
  return (
    <React.Suspense
      fallback={
        <div className="flex flex-1 items-center justify-center">
          <LoaderCircle
            className="size-5 animate-spin text-muted-foreground"
            aria-hidden
          />
        </div>
      }
    >
      <UpgradePageContent />
    </React.Suspense>
  )
}
