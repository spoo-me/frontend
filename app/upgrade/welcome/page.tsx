"use client"

import * as React from "react"
import { useRouter, useSearchParams } from "next/navigation"
import { LoaderCircle } from "lucide-react"
import { toast } from "sonner"

import { completeProOnboarding, SpooApiError } from "@/lib/api"
import { trackProOnboarding } from "@/lib/analytics"
import { safeReturnPath } from "@/lib/entitlements/return-flow"
import { useAuth } from "@/components/auth/auth-context"
import { useEntitlements } from "@/hooks/use-entitlements"
import { ProWelcomeModal } from "@/components/plan/pro-welcome-modal"

function ProWelcomeContent() {
  const router = useRouter()
  const params = useSearchParams()
  const returnTo = safeReturnPath(params.get("return"))
  const hasCustomReturn = returnTo !== "/dashboard"

  const { user, setUser } = useAuth()
  const { entitlements, settled } = useEntitlements()

  const startedTracked = React.useRef(false)
  const stampedRef = React.useRef(false)

  const isPro = entitlements?.plan.name === "pro"

  React.useEffect(() => {
    if (settled && !isPro) {
      router.replace("/upgrade")
    }
  }, [settled, isPro, router])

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
      if (stampedRef.current) return
      if (!user || user.pro_onboarded_at !== null) return
      stampedRef.current = true
      trackProOnboarding(reason)
      try {
        await completeProOnboarding()
        setUser({ ...user, pro_onboarded_at: new Date().toISOString() })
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
