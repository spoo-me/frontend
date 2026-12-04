"use client"

import * as React from "react"
import { useQuery } from "@tanstack/react-query"
import { Crown, Plus } from "lucide-react"
import { HoverCard } from "radix-ui"

import { getPlans, type FeatureName, type LimitName } from "@/lib/api"
import { LIMIT_COPY } from "@/lib/entitlements/copy"
import { useEntitlements, useFeature, useLimit } from "@/hooks/use-entitlements"
import { cn } from "@/lib/utils"
import { Button } from "@/components/ui/button"
import { PRO_BUTTON } from "./pro-mark"
import { UpsellDialog, type UpsellTrigger } from "./upsell-dialog"

/**
 * The add button of a counted resource. Never disabled: at the limit, or
 * while the feature itself is locked, it turns into the Pro button and leads
 * to /upgrade instead of adding.
 */
export function Limited({
  limit,
  feature,
  onAdd,
  children,
  className,
}: {
  limit: LimitName
  /** The feature that owns the resource; locked gates before the count does. */
  feature?: FeatureName
  onAdd: () => void
  children: React.ReactNode
  className?: string
}) {
  const view = useLimit(limit)
  const locked = useFeature(feature ?? "custom_domains") === "locked"
  const [open, setOpen] = React.useState(false)
  const trigger: UpsellTrigger =
    feature && locked
      ? { kind: "features", features: [feature] }
      : { kind: "limit", limit }
  const { entitlements } = useEntitlements()
  const plans = useQuery({ queryKey: ["plans"], queryFn: getPlans })
  const proMax = plans.data?.plans.find((p) => p.name === "pro")?.limits[limit]
  const raisesLimit =
    proMax === -1 || (proMax !== undefined && proMax > view.max)
  const gated = (feature !== undefined && locked) || view.atLimit
  const upsell =
    gated &&
    entitlements?.plan.name !== "pro" &&
    ((feature !== undefined && locked) || raisesLimit)
  return (
    <>
      <Button
        className={cn(className, upsell && PRO_BUTTON)}
        onClick={gated ? () => setOpen(true) : onAdd}
      >
        {upsell ? (
          <Crown data-icon="inline-start" />
        ) : (
          <Plus data-icon="inline-start" />
        )}
        {children}
      </Button>
      <UpsellDialog trigger={trigger} open={open} onOpenChange={setOpen} />
    </>
  )
}

/** How much of a counted resource is in use, on its own line under a page
 * description. Hovering it shows each plan's allowance, and on Free a way up. */
export function LimitUsage({
  limit,
  noun,
}: {
  limit: LimitName
  /** Plural, as it reads after the count: "2 / 10 endpoints used". */
  noun: string
}) {
  const view = useLimit(limit)
  const { entitlements } = useEntitlements()
  const plans = useQuery({ queryKey: ["plans"], queryFn: getPlans })
  const [upsell, setUpsell] = React.useState(false)
  if (view.unlimited || view.max <= 0) return null
  const share = Math.min(1, view.used / view.max)
  const current = entitlements?.plan.name === "pro" ? "pro" : "free"
  const allowance = (name: "free" | "pro") =>
    plans.data?.plans.find((p) => p.name === name)?.limits[limit]
  const free = allowance("free")
  const pro = allowance("pro")
  const same = free !== undefined && free === pro
  const raises = current === "free" && pro !== undefined && pro !== free
  return (
    <HoverCard.Root openDelay={150} closeDelay={100}>
      <HoverCard.Trigger asChild>
        <span className="mt-2 flex w-fit cursor-default items-center gap-2 text-[13px]">
          <UsageRing share={share} />
          <span>
            <span className="font-medium text-foreground tabular-nums">
              {view.used} / {view.max}
            </span>{" "}
            {noun} used
          </span>
        </span>
      </HoverCard.Trigger>
      <HoverCard.Portal>
        <HoverCard.Content
          side="bottom"
          align="start"
          sideOffset={8}
          className="data-[state=open]:fade-in-0 data-[state=closed]:fade-out-0 data-[side=bottom]:slide-in-from-top-0.5 z-50 w-56 rounded-lg border border-border/60 bg-popover p-3 text-[13px] text-popover-foreground shadow-[0_8px_24px_-8px_rgb(0_0_0/0.5)] data-[state=closed]:animate-out data-[state=open]:animate-in"
        >
          <div className="flex items-baseline justify-between gap-3 border-border/60 border-b pb-2">
            <span className="font-medium text-foreground">
              {LIMIT_COPY[limit].label}
            </span>
            <span className="text-muted-foreground tabular-nums">
              {Math.max(0, view.max - view.used)} left
            </span>
          </div>
          {same ? (
            <p className="mt-2 text-muted-foreground leading-snug">
              Same {view.max} on every plan.
              {limit === "api_keys_max" && " Revoked keys don't count."}
            </p>
          ) : (
            <ul className="mt-2 flex flex-col gap-1">
              {(["free", "pro"] as const).map((name) => (
                <li
                  key={name}
                  className={cn(
                    "flex justify-between",
                    name === current
                      ? "text-foreground"
                      : "text-muted-foreground"
                  )}
                >
                  <span>
                    {name === "free" ? "Free" : "Pro"}
                    {name === current && (
                      <span className="text-muted-foreground">
                        {" "}
                        · your plan
                      </span>
                    )}
                  </span>
                  <span className="tabular-nums">{allowance(name) ?? "…"}</span>
                </li>
              ))}
            </ul>
          )}
          {raises && (
            <Button
              className={cn("mt-3 w-full", PRO_BUTTON)}
              onClick={() => setUpsell(true)}
            >
              <Crown data-icon="inline-start" />
              Upgrade to Pro
            </Button>
          )}
        </HoverCard.Content>
      </HoverCard.Portal>
      <UpsellDialog
        trigger={{ kind: "limit", limit }}
        open={upsell}
        onOpenChange={setUpsell}
      />
    </HoverCard.Root>
  )
}

function UsageRing({ share }: { share: number }) {
  return (
    <svg viewBox="0 0 16 16" className="size-3.5 -rotate-90" aria-hidden>
      <circle
        cx="8"
        cy="8"
        r="6"
        fill="none"
        strokeWidth="2.5"
        className="stroke-foreground/20"
      />
      <circle
        cx="8"
        cy="8"
        r="6"
        fill="none"
        strokeWidth="2.5"
        pathLength={100}
        strokeDasharray={`${share * 100} 100`}
        className={share > 0 ? "stroke-foreground" : "hidden"}
      />
    </svg>
  )
}
