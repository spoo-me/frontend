"use client"

import type { FeatureName } from "@/lib/api"
import { useFeature } from "@/hooks/use-entitlements"
import { cn } from "@/lib/utils"

/** The one Pro mark; every paid feature points here, so its look changes only here. */
export function ProMark({
  className,
  onPrimary = false,
}: {
  className?: string
  size?: "xs" | "sm" | "md"
  /** Buttons carry no mark; the sidebar nav shows it once. */
  onPrimary?: boolean
}) {
  if (onPrimary) return null
  return (
    <span
      aria-label="Pro"
      className={cn(
        "inline-flex items-center rounded-full bg-brand/10 px-1.5 font-medium text-[11px] text-brand",
        className
      )}
    >
      Pro
    </span>
  )
}

/** The mark next to a section title, only while the account lacks the feature. */
export function FeatureMark({ feature }: { feature: FeatureName }) {
  return useFeature(feature) === "locked" ? <ProMark /> : null
}
