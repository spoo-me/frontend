"use client"

import Link from "next/link"
import { ArrowUpRight } from "lucide-react"

import { billingSummary, YEARLY_HREF } from "@/lib/billing-summary"
import { usePlan } from "@/hooks/use-entitlements"
import { Button } from "@/components/ui/button"
import { PortalButton } from "./plan-banner"

/**
 * The settings billing block: how the account pays, what happens next, and
 * the actions that fit (a yearly term and the billing portal on Pro, an
 * upgrade link on Free).
 */
export function PlanRow() {
  const plan = usePlan()
  if (!plan) return null
  const summary = billingSummary(plan)

  if (!summary) {
    return (
      <div className="flex w-full flex-wrap items-center justify-between gap-3">
        <span className="text-[13px] text-foreground">Free</span>
        <Button variant="outline" size="sm" asChild>
          <Link href="/upgrade?from=plan&return=/dashboard/settings">
            Upgrade to Pro
            <ArrowUpRight className="size-3.5" />
          </Link>
        </Button>
      </div>
    )
  }

  return (
    <div className="flex w-full flex-col gap-3 sm:items-end">
      <div className="flex flex-col gap-0.5 text-[13px] sm:items-end">
        <span className="flex items-center gap-2 font-medium text-foreground">
          {summary.title}
          {summary.founding && (
            <span className="font-normal text-muted-foreground">
              founding member
            </span>
          )}
        </span>
        {summary.next && (
          <span className="text-muted-foreground">{summary.next}</span>
        )}
      </div>
      <div className="flex flex-wrap items-center gap-2">
        {summary.yearlyAction && (
          <Button variant="outline" size="sm" asChild>
            <Link href={YEARLY_HREF}>{summary.yearlyAction}</Link>
          </Button>
        )}
        {summary.portal && (
          <PortalButton size="sm">Manage billing</PortalButton>
        )}
      </div>
      <p className="text-[13px] text-muted-foreground">
        14-day refund on every payment. Email support@spoo.me.
      </p>
    </div>
  )
}
