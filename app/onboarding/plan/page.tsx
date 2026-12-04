"use client"

import * as React from "react"
import { useRouter } from "next/navigation"

import { PlanStep } from "@/components/onboarding/steps/plan-step"
import { useOnboarding } from "@/components/onboarding/use-onboarding"
import { useEntitlements } from "@/hooks/use-entitlements"
import { PRICING_ENABLED } from "@/lib/flags"
import { STEP_ROUTES } from "@/lib/onboarding"
import { peekSignupPlan, stashSignupPlan } from "@/lib/signup-plan"

export default function PlanPage() {
  const { advance } = useOnboarding()
  const router = useRouter()
  const { entitlements } = useEntitlements()
  const plan = entitlements?.plan.name ?? null
  const [choseProAtSignup, setChoseProAtSignup] = React.useState<
    boolean | null
  >(null)
  React.useEffect(() => setChoseProAtSignup(peekSignupPlan() === "pro"), [])
  // Only a Free account that has not already chosen Pro sees the choice.
  const skip =
    !PRICING_ENABLED ||
    (plan !== null && plan !== "free") ||
    choseProAtSignup === true

  React.useEffect(() => {
    if (skip) router.replace(STEP_ROUTES.recap)
  }, [skip, router])

  if (skip || plan === null || choseProAtSignup === null) return null
  return (
    <PlanStep
      onFree={() => advance("recap")}
      onPro={() => {
        stashSignupPlan("pro")
        advance("recap")
      }}
    />
  )
}
