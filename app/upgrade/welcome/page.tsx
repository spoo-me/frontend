"use client"

import * as React from "react"
import { useRouter, useSearchParams } from "next/navigation"
import { LoaderCircle } from "lucide-react"
import { toast } from "sonner"

import { completeProOnboarding, SpooApiError } from "@/lib/api"
import { trackProOnboarding } from "@/lib/analytics"
import {
  markPostUpgradeBypass,
  planIsPaid,
  safeReturnPath,
} from "@/lib/entitlements/return-flow"
import { useAuth } from "@/components/auth/auth-context"
import { useEntitlements } from "@/hooks/use-entitlements"
import { ProWelcomeModal } from "@/components/plan/pro-welcome-modal"
import { Button } from "@/components/ui/button"

function ProWelcomeContent() {
  const router = useRouter()
  const params = useSearchParams()
  const returnTo = safeReturnPath(params.get("return"))
  const hasCustomReturn = returnTo !== "/dashboard"

  const { user, setUser } = useAuth()
  const { entitlements, settled, isError, refresh } = useEntitlements()

  const startedTracked = React.useRef(false)
  const stampedRef = React.useRef(false)
  const [retrying, setRetrying] = React.useState(false)

  const isPro = planIsPaid(entitlements?.plan)

  React.useEffect(() => {
    if (settled && !isError && !isPro) {
      router.replace("/upgrade")
    }
  }, [settled, isError, isPro, router])

  React.useEffect(() => {
    if (
      settled &&
      isPro &&
      user?.pro_onboarded_at === null &&
      !startedTracked.current
    ) {
      startedTracked.current = true
      trackProOnboarding("started")
    }
  }, [settled, isPro, user?.pro_onboarded_at])

  const stampOnboarding = React.useCallback(
    async (reason: "completed" | "dismissed") => {
      markPostUpgradeBypass()
      if (stampedRef.current) return
      if (!user || user.pro_onboarded_at !== null) return
      stampedRef.current = true
      setUser({ ...user, pro_onboarded_at: new Date().toISOString() })
      trackProOnboarding(reason)
      try {
        await completeProOnboarding()
      } catch (err) {
        if (err instanceof SpooApiError && err.status === 403) return
        toast.error(
          err instanceof SpooApiError
            ? err.message
            : "Couldn't save your setup progress."
        )
      }
    },
    [user, setUser]
  )

  function finish(reason: "completed" | "dismissed") {
    void stampOnboarding(reason)
    router.push(returnTo)
  }

  async function handleRetry() {
    if (retrying) return
    setRetrying(true)
    try {
      await refresh()
    } finally {
      setRetrying(false)
    }
  }

  if (isError && !isPro) {
    return (
      <div className="flex flex-1 items-center justify-center p-6">
        <div className="w-full max-w-sm space-y-4 rounded-2xl border border-border/60 bg-card p-6 text-center shadow-card">
          <div className="space-y-1.5">
            <h1 className="font-medium text-base text-foreground tracking-tight">
              Couldn&apos;t load your plan
            </h1>
            <p className="text-[13px] text-muted-foreground leading-relaxed">
              Check your connection and try again to continue setting up Pro.
            </p>
          </div>
          <Button
            type="button"
            variant="outline"
            disabled={retrying}
            onClick={() => void handleRetry()}
          >
            {retrying && (
              <LoaderCircle
                className="size-3.5 animate-spin"
                data-icon="inline-start"
              />
            )}
            Retry
          </Button>
        </div>
      </div>
    )
  }

  if (!settled || !isPro) {
    return (
      <div className="flex flex-1 items-center justify-center">
        <LoaderCircle
          className="size-5 animate-spin text-muted-foreground"
          aria-hidden
        />
      </div>
    )
  }

  return (
    <div className="pattern-dots flex flex-1 items-center justify-center">
      <ProWelcomeModal
        open
        returnLabel={
          hasCustomReturn ? "Continue to where you left off" : "Go to dashboard"
        }
        onDismiss={() => finish("dismissed")}
        onComplete={() => finish("completed")}
        onLaunch={() => void stampOnboarding("completed")}
      />
    </div>
  )
}

export default function ProWelcomePage() {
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
      <ProWelcomeContent />
    </React.Suspense>
  )
}
