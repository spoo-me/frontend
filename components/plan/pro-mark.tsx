"use client"

import { Crown } from "lucide-react"

import type { FeatureName } from "@/lib/api"
import { useFeature } from "@/hooks/use-entitlements"
import { cn } from "@/lib/utils"
import { ProLock } from "@/components/plan/pro-lock"

/** The one Pro mark; every paid feature points here, so its look changes only here. */
export function ProMark({
  className,
}: {
  className?: string
  size?: "xs" | "sm" | "md"
}) {
  return (
    <span
      aria-label="Pro"
      className={cn(
        "inline-flex items-center gap-1 rounded-full bg-brand/10 px-1.5 font-medium text-[11px] text-brand",
        className
      )}
    >
      <Crown className="size-3" aria-hidden />
      Pro
    </span>
  )
}

/** A primary button whose click leads to /upgrade: the Pro badge's tint, crown first. */
export const PRO_BUTTON =
  "border-brand/20 text-brand [--btn-c:color-mix(in_oklch,var(--brand)_10%,var(--background))] hover:[--btn-c:color-mix(in_oklch,var(--brand)_16%,var(--background))] dark:text-brand dark:hover:from-(--btn-c)"

/** The mark next to a section title, only while the account lacks the
    feature; hovering it says what Pro unlocks and offers the upgrade. */
export function FeatureMark({ feature }: { feature: FeatureName }) {
  if (useFeature(feature) !== "locked") return null
  return (
    <ProLock feature={feature} locked>
      <ProMark className="cursor-default" />
    </ProLock>
  )
}
