"use client"

import * as React from "react"
import { usePathname } from "next/navigation"
import { toast } from "sonner"

import { completeProOnboarding, SpooApiError } from "@/lib/api"
import { trackProOnboarding } from "@/lib/analytics"
import { hasStashedDraft } from "@/lib/entitlements/draft-stash"
import {
  isPostUpgradeBypassed,
  markPostUpgradeBypass,
  planIsPaid,
} from "@/lib/entitlements/return-flow"
import { onLinkComposerOpen } from "@/components/dashboard/links/composer"
import { useAuth } from "@/components/auth/auth-context"
import { useEntitlements } from "@/hooks/use-entitlements"
import { ProWelcomeModal } from "@/components/plan/pro-welcome-modal"

/**
 * Shown once over the live dashboard when a Pro account has not finished
 * post-upgrade onboarding yet. Waits if the link composer is open (e.g. a
 * draft restored after checkout), respects intentional post-upgrade bypasses
 * or stashed drafts, and stays quiet on /upgrade/* where /upgrade/welcome
 * already renders the same modal.
 */
export function ProTour() {
  const pathname = usePathname()
  const { entitlements } = useEntitlements()
  const { user, setUser } = useAuth()
  const [dismissed, setDismissed] = React.useState(false)
  const [composerOpen, setComposerOpen] = React.useState(false)
  const startedTracked = React.useRef(false)
  const stampedRef = React.useRef(false)

  React.useEffect(() => onLinkComposerOpen(setComposerOpen), [])

  const onUpgradeFlow = pathname?.startsWith("/upgrade") ?? false
  const open =
    !dismissed &&
    !composerOpen &&
    !onUpgradeFlow &&
    planIsPaid(entitlements?.plan) &&
    user?.pro_onboarded_at === null &&
    !isPostUpgradeBypassed() &&
    !hasStashedDraft()

  React.useEffect(() => {
    if (open && !startedTracked.current) {
      startedTracked.current = true
      trackProOnboarding("started")
    }
  }, [open])

  async function stamp(reason: "completed" | "dismissed") {
    setDismissed(true)
    markPostUpgradeBypass()
    if (stampedRef.current) return
    stampedRef.current = true
    if (user) setUser({ ...user, pro_onboarded_at: new Date().toISOString() })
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
  }

  if (!open) return null

  return (
    <ProWelcomeModal
      open={open}
      onDismiss={() => void stamp("dismissed")}
      onComplete={() => void stamp("completed")}
    />
  )
}
