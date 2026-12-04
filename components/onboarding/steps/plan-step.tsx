"use client"

import * as React from "react"
import { useQuery } from "@tanstack/react-query"

import { getPlans, type Cadence } from "@/lib/api"
import { Button } from "@/components/ui/button"
import { Tier } from "@/app/pricing/pricing-client"
import {
  CadenceToggle,
  PlanPrice,
  planFeatures,
  useProPricing,
} from "@/components/plan/plan-tiers"
import { yearlySavingPercent } from "@/lib/plan-table"

/** Free and Pro side by side, the same cards /pricing shows. Free is the
    quiet default; picking Pro sends the account to /upgrade once it finishes. */
export function PlanStep({
  onFree,
  onPro,
}: {
  onFree: () => void
  onPro: () => void
}) {
  const plans = useQuery({ queryKey: ["plans"], queryFn: getPlans })
  const [cadence, setCadence] = React.useState<Cadence>("year")
  const dir = cadence === "year" ? -1 : 1
  const pro = useProPricing(plans.data, cadence)
  const features = planFeatures(plans.data)

  return (
    <div className="flex w-full flex-col items-center text-center">
      <h1 className="text-balance font-medium text-3xl text-foreground tracking-tight sm:text-4xl">
        Pick a plan
      </h1>
      <p className="mt-3 max-w-md text-muted-foreground text-sm leading-relaxed">
        Free covers every link and every click. You can upgrade or switch back
        anytime from settings.
      </p>
      <div className="mt-8">
        <CadenceToggle
          value={cadence}
          onChange={setCadence}
          saving={yearlySavingPercent(plans.data?.prices)}
        />
      </div>
      <div className="mt-8 grid w-full max-w-3xl grid-cols-1 rounded-2xl border border-border/60 text-left md:grid-cols-2">
        <Tier
          name="Free"
          tagline="For every link you make and every click on it."
          price={<PlanPrice amount={0} note="forever" dir={dir} />}
          note="no card needed"
          cta={
            <Button
              variant="outline"
              size="lg"
              className="h-10 w-full"
              onClick={onFree}
            >
              Continue with Free
            </Button>
          }
          leadIn="Free includes:"
          features={features.free}
        />
        <Tier
          name="Pro"
          highlight
          tagline="For links that carry your brand."
          price={
            <PlanPrice
              amount={pro.amount}
              struck={pro.struck}
              note={cadence === "monthly" ? "/month" : "/year"}
              dir={dir}
            />
          }
          note={pro.note}
          cta={
            <Button size="lg" className="h-10 w-full" onClick={onPro}>
              Get Pro
            </Button>
          }
          leadIn="Everything in Free, plus:"
          features={features.pro}
        />
      </div>
    </div>
  )
}
