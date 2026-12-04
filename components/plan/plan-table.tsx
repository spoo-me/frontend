"use client"

import * as React from "react"
import { ChevronDown } from "lucide-react"

import type { Cadence, PlansResponse } from "@/lib/api"
import {
  buildPlanGroups,
  yearlySavingPercent,
  type PlanColumn,
  type PlanGroupName,
  type PlanRow,
} from "@/lib/plan-table"
import { cn } from "@/lib/utils"
import { PlanCellValue } from "./plan-cell"
import { GROUP_ICON, ROW_ICON } from "./plan-icons"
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
} from "./plan-tiers"
import { WaitlistForm } from "./waitlist-form"

/**
 * The /upgrade plan table: a top bar with the cadence switch, the three
 * tiers built from the same pieces as /pricing, then feature groups whose
 * cells show the value per plan. Every number comes from GET /api/v1/plans;
 * the caller only decides the buttons.
 */
const COLUMNS: PlanColumn[] = ["free", "pro", "business"]
const COLUMN_NAME: Record<PlanColumn, string> = {
  free: "Free",
  pro: "Pro",
  business: "Business",
}

/** Label column plus three equal plan columns; the same track on every row. */
const GRID = "lg:grid lg:grid-cols-[minmax(0,1.1fr)_repeat(3,minmax(0,1fr))]"
const PRO_COLUMN = "lg:border-x lg:border-border/60 lg:bg-muted/30"

export function PlanTable({
  title,
  subtitle,
  plans,
  loading,
  cadence,
  onCadence,
  freeAction,
  proAction,
  proNote,
  className,
}: {
  title: React.ReactNode
  subtitle?: React.ReactNode
  plans: PlansResponse | undefined
  loading: boolean
  cadence: Cadence
  onCadence: (c: Cadence) => void
  /** What the Free header offers: a button, or a mono "Your plan". */
  freeAction: React.ReactNode
  /** What the Pro header offers: signup, checkout, or the billing portal. */
  proAction: React.ReactNode
  /** Replaces Pro's price note, such as "your plan" for a Pro account. */
  proNote?: string
  className?: string
}) {
  const saving = yearlySavingPercent(plans?.prices)
  const pro = useProPricing(plans, cadence)
  const features = planFeatures(plans)
  const dir = cadence === "year" ? -1 : 1
  const groups = buildPlanGroups(plans?.plans)
  const [closed, setClosed] = React.useState<Set<PlanGroupName>>(new Set())
  const toggle = (name: PlanGroupName) =>
    setClosed((prev) => {
      const next = new Set(prev)
      if (next.has(name)) next.delete(name)
      else next.add(name)
      return next
    })

  return (
    <div className={cn("w-full", className)}>
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div className="min-w-0">{title}</div>
      </div>
      {subtitle && (
        <div className="mt-1 max-w-xl text-muted-foreground text-sm">
          {subtitle}
        </div>
      )}

      <div className="mt-4 lg:hidden">
        <CadenceToggle value={cadence} onChange={onCadence} saving={saving} />
      </div>

      <div className="mt-8 overflow-hidden rounded-xl border border-border/60 bg-card">
        <div
          className={cn(
            "grid gap-px bg-border/60 lg:gap-0 lg:bg-transparent",
            GRID
          )}
        >
          <div className="hidden flex-col items-start gap-3 bg-card p-6 lg:flex">
            <CadenceToggle
              value={cadence}
              onChange={onCadence}
              saving={saving}
            />
            <p className="text-[13px] text-muted-foreground">
              14-day refund on every payment.
            </p>
          </div>
          <PlanHeader
            name="Free"
            tagline="For every link you make and every click on it."
            price={<PlanPrice amount={0} note="forever" dir={dir} />}
            note="no card needed"
            action={freeAction}
            leadIn="Free includes:"
            features={features.free}
          />
          <PlanHeader
            name="Pro"
            highlight
            tagline="For links that carry your brand."
            price={
              <PlanPrice
                amount={loading ? undefined : pro.amount}
                struck={pro.struck}
                note={cadence === "monthly" ? "/month" : "/year"}
                dir={dir}
              />
            }
            note={proNote ?? pro.note}
            action={proAction}
            leadIn="Everything in Free, plus:"
            features={features.pro}
          />
          <PlanHeader
            name="Business"
            tagline="For teams that need control and support."
            price={<SoonPrice />}
            note=""
            action={<WaitlistForm />}
            leadIn="Everything in Pro, plus:"
            features={BUSINESS_FEATURES}
          />
        </div>

        {groups.map((group) => {
          const Icon = GROUP_ICON[group.name]
          const open = !closed.has(group.name)
          return (
            <section key={group.name} className="border-border/60 border-t">
              <button
                type="button"
                aria-expanded={open}
                onClick={() => toggle(group.name)}
                className="flex w-full items-center gap-2 bg-muted/50 px-4 py-4 text-left transition-colors duration-150 hover:bg-muted/80"
              >
                <Icon
                  className="size-3.5 text-muted-foreground"
                  strokeWidth={1.75}
                />
                <span className="label-mono text-foreground/80">
                  {group.name}
                </span>
                <ChevronDown
                  className={cn(
                    "ml-auto size-3.5 text-muted-foreground transition-transform duration-200",
                    !open && "-rotate-90"
                  )}
                />
              </button>
              {open &&
                group.rows.map((row) => (
                  <div
                    key={row.label}
                    className={cn(
                      "border-border/60 border-t px-4 py-3 lg:px-0 lg:py-0",
                      GRID
                    )}
                  >
                    <RowLabel row={row} />
                    <div className="mt-2 grid grid-cols-3 gap-2 lg:contents">
                      {COLUMNS.map((column) => (
                        <div
                          key={column}
                          className={cn(
                            "min-w-0 lg:flex lg:items-center lg:px-4 lg:py-3",
                            column === "pro" && PRO_COLUMN
                          )}
                        >
                          <span className="label-mono block text-muted-foreground/50 lg:hidden">
                            {COLUMN_NAME[column]}
                          </span>
                          <PlanCellValue cell={row.cells[column]} />
                        </div>
                      ))}
                    </div>
                  </div>
                ))}
            </section>
          )
        })}

        <div
          className={cn(
            "hidden border-border/60 border-t [&>div>button]:w-full",
            GRID
          )}
        >
          <div />
          <div className="p-4">{freeAction}</div>
          <div className={cn("p-4", PRO_COLUMN)}>{proAction}</div>
          <div className="p-4">
            <WaitlistForm />
          </div>
        </div>
      </div>
    </div>
  )
}

function PlanHeader({
  name,
  tagline,
  price,
  note,
  action,
  leadIn,
  features,
  highlight = false,
}: {
  name: string
  tagline: string
  price: React.ReactNode
  note: string
  action: React.ReactNode
  leadIn: string
  features: FeatureLine[]
  highlight?: boolean
}) {
  return (
    <div
      className={cn(
        "@container flex flex-col bg-card p-6",
        highlight && PRO_COLUMN,
        highlight && "max-lg:bg-muted/30"
      )}
    >
      <h2 className="flex h-8 items-center gap-2.5 font-medium text-2xl text-foreground tracking-tight">
        {name}
        {highlight && <BrandPill>Most popular</BrandPill>}
      </h2>
      <p className="mt-1.5 min-h-12 text-[15px] text-muted-foreground leading-6">
        {tagline}
      </p>
      <div className="mt-6">{price}</div>
      <p className="mt-1 h-5 truncate text-[13px] text-muted-foreground tabular-nums">
        {note}
      </p>
      <div className="mt-6 [&>button]:w-full">{action}</div>
      <FeatureList leadIn={leadIn} features={features} />
    </div>
  )
}

function RowLabel({ row }: { row: PlanRow }) {
  const Icon = ROW_ICON[row.key]
  return (
    <span className="flex items-center gap-2 text-foreground text-sm lg:px-4 lg:py-3">
      <Icon
        className="size-3.5 shrink-0 text-muted-foreground"
        strokeWidth={1.75}
      />
      {row.label}
    </span>
  )
}
