"use client"

import * as React from "react"
import Link from "next/link"
import { useRouter, useSearchParams } from "next/navigation"
import { Crown, LoaderCircle } from "lucide-react"

import { trackUpgradeCompleted } from "@/lib/analytics"
import { hasStashedDraft } from "@/lib/entitlements/draft-stash"
import {
  clearPostUpgradeBypass,
  clearStashedVersion,
  markPostUpgradeBypass,
  PATIENCE_MS,
  paymentLanded,
  planIsPaid,
  POLL_INTERVAL_MS,
  readStashedVersion,
  resolvePostUpgradePath,
  safeReturnPath,
} from "@/lib/entitlements/return-flow"
import { useAuth } from "@/components/auth/auth-context"
import { useEntitlements } from "@/hooks/use-entitlements"
import { DitherSurface } from "@/components/plan/dither-surface"
import { Button } from "@/components/ui/button"

/**
 * Where checkout sends the browser back. Polls entitlements every two
 * seconds until the server's version moves past the one the user left
 * with and the plan reads as paid, then routes to /upgrade/welcome for
 * general first-time upgrades or straight back to the page that sent them.
 */
function UpgradeReturnContent() {
  const router = useRouter()
  const params = useSearchParams()
  const returnTo = safeReturnPath(params.get("return"))
  const from = params.get("from")
  const { user, loading: authLoading } = useAuth()
  const { entitlements, settled, isPlaceholderData, refresh } =
    useEntitlements()
  const baseline = React.useRef<number | null>(null)
  const started = React.useRef(Date.now())
  const [patient, setPatient] = React.useState(false)
  const [done, setDone] = React.useState(false)

  React.useEffect(() => {
    baseline.current = readStashedVersion()
  }, [])

  React.useEffect(() => {
    if (done || authLoading || !user || isPlaceholderData || !settled) return
    const version = entitlements?.version
    const paid = planIsPaid(entitlements?.plan)
    // No stash (a fresh tab): the first answer we see is the baseline, and
    // an already-paid answer is the landing.
    if (baseline.current === null && version !== undefined) {
      if (paid) {
        finish()
        return
      }
      baseline.current = version
    }
    if (paid && paymentLanded(baseline.current, version)) finish()

    function finish() {
      setDone(true)
      clearStashedVersion()
      trackUpgradeCompleted({
        waited_ms: Date.now() - started.current,
        ...(from ? { from } : {}),
      })
      const destination = resolvePostUpgradePath({
        returnTo,
        from,
        hasDraft: hasStashedDraft(),
        proOnboardedAt: user?.pro_onboarded_at ?? null,
      })
      if (destination.startsWith("/upgrade/welcome")) {
        clearPostUpgradeBypass()
      } else {
        markPostUpgradeBypass()
      }
      router.replace(destination)
    }
  }, [
    entitlements,
    settled,
    isPlaceholderData,
    done,
    authLoading,
    from,
    returnTo,
    router,
    user,
  ])

  React.useEffect(() => {
    if (done || authLoading || !user) return
    const poll = window.setInterval(() => {
      void refresh()
      if (Date.now() - started.current > PATIENCE_MS) setPatient(true)
    }, POLL_INTERVAL_MS)
    return () => window.clearInterval(poll)
  }, [done, authLoading, user, refresh])

  return (
    <div className="flex flex-1 flex-col items-center justify-center py-8">
      <div className="w-full max-w-md overflow-hidden rounded-2xl border border-border/60 bg-card shadow-card dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.03)]">
        <div className="relative h-24 overflow-hidden border-border/60 border-b bg-muted/25">
          <DitherSurface variant="band" phaseOffset={0.4} />
          <div className="relative z-10 flex h-full items-end justify-between px-6 pb-3.5">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-brand/25 bg-brand/10 px-2.5 py-0.5 font-medium text-brand text-xs">
              <Crown className="size-3" aria-hidden />
              Pro
            </span>
            <LoaderCircle
              className="size-4 animate-spin text-muted-foreground"
              aria-hidden
            />
          </div>
        </div>

        <div className="space-y-2 p-6">
          <h1 className="font-medium text-foreground text-lg tracking-tight">
            {patient
              ? "Still confirming your payment"
              : "Confirming your payment"}
          </h1>
          <p className="text-[13px] text-muted-foreground leading-relaxed">
            {patient
              ? "The payment provider is taking longer than usual to confirm. This page keeps checking, or you can head back to the dashboard and Pro will switch on the moment it lands."
              : "This takes a few seconds. You will continue automatically once Pro is active."}
          </p>

          {patient && (
            <div className="pt-3">
              <Button variant="outline" asChild>
                <Link href={returnTo}>Return to dashboard</Link>
              </Button>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}

export default function UpgradeReturnPage() {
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
      <UpgradeReturnContent />
    </React.Suspense>
  )
}
