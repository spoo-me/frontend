"use client"

import * as React from "react"
import Link from "next/link"
import { useQuery } from "@tanstack/react-query"
import { getPlans, type Cadence } from "@/lib/api"
import { trackPlanCtaClicked, trackPricingViewed } from "@/lib/analytics"
import { buildPlanGroups, yearlySavingPercent } from "@/lib/plan-table"
import { cn } from "@/lib/utils"
import { Button } from "@/components/ui/button"
import { PlanCellValue } from "@/components/plan/plan-cell"
import { ROW_ICON } from "@/components/plan/plan-icons"
import {
  BUSINESS_FEATURES,
  BrandPill,
  CadenceToggle,
  type FeatureLine,
  FeatureList,
  PlanPrice,
  planFeatures,
  useProPricing,
  SoonPrice,
} from "@/components/plan/plan-tiers"
import { WaitlistForm } from "@/components/plan/waitlist-form"

/**
 * The public pricing page. The words are the marketing decision and live
 * here; every number (prices, the founding window, the limits) comes from
 * GET /api/v1/plans so the page cannot disagree with what the backend
 * enforces.
 */
function usePlans() {
  return useQuery({ queryKey: ["plans"], queryFn: getPlans })
}

export function PricingTiers() {
  const plans = usePlans()
  const [cadence, setCadence] = React.useState<Cadence>("year")
  React.useEffect(() => {
    trackPricingViewed("pricing")
  }, [])
  // one year = cheaper = digits roll down; monthly = digits roll up
  const dir = cadence === "year" ? -1 : 1

  const data = plans.data
  const saving = yearlySavingPercent(data?.prices)
  const pro = useProPricing(data, cadence)
  const features = planFeatures(data)

  return (
    <div>
      {/* Billing toggle: sliding thumb */}
      <div className="flex justify-center">
        <CadenceToggle value={cadence} onChange={setCadence} saving={saving} />
      </div>

      {/* Tier band: flat columns, the highlighted tier pops out */}
      <div className="mt-10 grid grid-cols-1 rounded-2xl border border-border/60 lg:grid-cols-3">
        <Tier
          name="Free"
          tagline="For every link you make and every click on it."
          price={<PlanPrice amount={0} note="forever" dir={dir} />}
          note="no card needed"
          cta={
            <Button asChild size="lg" variant="outline" className="h-10 w-full">
              <Link href="/signup">Start free</Link>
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
            <Button asChild size="lg" className="h-10 w-full">
              <Link
                href="/signup?plan=pro"
                onClick={() => trackPlanCtaClicked("pro", cadence)}
              >
                Start Pro
              </Link>
            </Button>
          }
          leadIn="Everything in Free, plus:"
          features={features.pro}
        />
        <Tier
          id="business"
          name="Business"
          tagline="For teams that need control and support."
          price={<SoonPrice />}
          note=""
          cta={<WaitlistForm buttonClassName="h-10" />}
          leadIn="Everything in Pro, plus:"
          features={BUSINESS_FEATURES}
        />
      </div>
    </div>
  )
}

export function Tier({
  id,
  name,
  tagline,
  price,
  note,
  cta,
  leadIn,
  features,
  highlight = false,
}: {
  id?: string
  name: string
  tagline: string
  price: React.ReactNode
  note: string
  cta: React.ReactNode
  leadIn: string
  features: FeatureLine[]
  highlight?: boolean
}) {
  return (
    <div
      id={id}
      className={cn(
        "@container relative flex flex-col p-8",
        highlight &&
          "border-border/80 bg-card lg:-my-2 lg:rounded-2xl lg:border lg:pt-[39px] lg:shadow-[0_1px_2px_rgb(0_0_0/0.05),inset_0_1px_0_rgb(255_255_255/0.9)] dark:lg:shadow-[inset_0_1px_0_rgb(255_255_255/0.06)]"
      )}
    >
      <h3 className="flex h-8 items-center gap-2.5 font-medium text-2xl text-foreground tracking-tight">
        {name}
        {highlight && <BrandPill>Most popular</BrandPill>}
      </h3>
      <p className="mt-1.5 text-[15px] text-muted-foreground leading-6">
        {tagline}
      </p>
      <div className="mt-6">{price}</div>
      <p className="mt-1 h-5 truncate text-[13px] text-muted-foreground tabular-nums">
        {note}
      </p>
      <div className="mt-6">{cta}</div>
      <FeatureList leadIn={leadIn} features={features} />
    </div>
  )
}

/* ----------------------------- comparison table ---------------------------- */

const COLUMNS = ["free", "pro", "business"] as const

export function PricingTable() {
  const plans = usePlans()
  const groups = buildPlanGroups(plans.data?.plans)
  const cols = ["Free", "Pro", "Business"]
  return (
    <div className="overflow-x-auto">
      <div className="min-w-[40rem]">
        <div className="grid grid-cols-[1.5fr_1fr_1fr_1fr] border-border/60 border-b">
          <div className="p-4 font-medium text-muted-foreground text-sm">
            Features
          </div>
          {cols.map((c) => (
            <div
              key={c}
              className={cn(
                "p-4 text-center font-semibold text-foreground text-sm",
                c === "Pro" &&
                  "rounded-t-xl border-border/60 border-x border-t bg-card"
              )}
            >
              {c}
            </div>
          ))}
        </div>

        {groups.map((g) => {
          return (
            <React.Fragment key={g.name}>
              <div className="grid grid-cols-[1.5fr_1fr_1fr_1fr] border-border/40 border-b">
                <div className="px-4 pt-10 pb-3">
                  <h4 className="font-medium text-[15px] text-foreground">
                    {g.name}
                  </h4>
                </div>
                <div />
                <div className="border-border/60 border-x bg-card" />
                <div />
              </div>
              {g.rows.map((row) => {
                const RowIcon = ROW_ICON[row.key]
                return (
                  <div
                    key={row.key}
                    className="grid grid-cols-[1.5fr_1fr_1fr_1fr] border-border/40 border-b"
                  >
                    <div className="flex items-center gap-2.5 p-4 text-[15px] text-foreground">
                      <RowIcon
                        className="size-4 shrink-0 text-muted-foreground"
                        strokeWidth={1.5}
                      />
                      {row.label}
                    </div>
                    {COLUMNS.map((column) => (
                      <div
                        key={column}
                        className={cn(
                          "flex items-center justify-center p-4",
                          column === "pro" &&
                            "border-border/60 border-x bg-card"
                        )}
                      >
                        <PlanCellValue cell={row.cells[column]} />
                      </div>
                    ))}
                  </div>
                )
              })}
            </React.Fragment>
          )
        })}

        {/* CTA footer row */}
        <div className="grid grid-cols-[1.5fr_1fr_1fr_1fr]">
          <div />
          <div className="p-4">
            <Button asChild variant="outline" size="lg" className="h-10 w-full">
              <Link href="/signup">Start free</Link>
            </Button>
          </div>
          <div className="rounded-b-xl border-border/60 border-x border-b bg-card p-4">
            <Button asChild size="lg" className="h-10 w-full">
              <Link href="/signup?plan=pro">Start Pro</Link>
            </Button>
          </div>
          <div className="p-4">
            <WaitlistForm buttonClassName="h-10" />
          </div>
        </div>
      </div>
    </div>
  )
}
