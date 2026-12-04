"use client"

import * as React from "react"
import { Crown } from "lucide-react"
import { HoverCard } from "radix-ui"

import type { FeatureName } from "@/lib/api"
import { FEATURE_COPY } from "@/lib/entitlements/copy"
import { cn } from "@/lib/utils"
import { Button } from "@/components/ui/button"
import { PRO_BUTTON } from "@/components/plan/pro-mark"
import { UpsellDialog } from "@/components/plan/upsell-dialog"

/**
 * The card on a locked control: one line saying what Pro unlocks and the
 * upgrade button, shown on hover. Pass `locked={false}` to render the
 * control bare. The render prop's `upsell` opens checkout, for controls
 * that should upgrade when pressed too.
 */
export function ProLock({
  feature,
  locked,
  message,
  side = "top",
  align = "center",
  children,
}: {
  feature: FeatureName
  locked: boolean
  /** One sentence; defaults to the feature's blurb. */
  message?: string
  side?: "top" | "bottom"
  align?: "start" | "center" | "end"
  children: React.ReactNode | ((upsell: () => void) => React.ReactNode)
}) {
  const [upsell, setUpsell] = React.useState(false)
  const open = React.useCallback(() => setUpsell(true), [])
  const content = typeof children === "function" ? children(open) : children
  if (!locked) return <>{content}</>
  return (
    <>
      <HoverCard.Root openDelay={150} closeDelay={100}>
        <HoverCard.Trigger asChild>
          <span className="inline-flex">{content}</span>
        </HoverCard.Trigger>
        <HoverCard.Portal>
          <HoverCard.Content
            side={side}
            align={align}
            sideOffset={8}
            onClick={(e) => e.stopPropagation()}
            className="z-50 w-60 rounded-lg border border-border/60 bg-popover p-3 text-center text-[13px] text-popover-foreground shadow-[0_8px_24px_-8px_rgb(0_0_0/0.5)]"
          >
            <p className="text-muted-foreground leading-snug">
              {message ?? FEATURE_COPY[feature].blurb}
            </p>
            <Button
              type="button"
              className={cn("mt-3 w-full", PRO_BUTTON)}
              onClick={(e) => {
                e.stopPropagation()
                open()
              }}
            >
              <Crown data-icon="inline-start" />
              Upgrade to Pro
            </Button>
          </HoverCard.Content>
        </HoverCard.Portal>
      </HoverCard.Root>
      <span onClick={(e) => e.stopPropagation()}>
        <UpsellDialog
          trigger={{ kind: "features", features: [feature] }}
          open={upsell}
          onOpenChange={setUpsell}
        />
      </span>
    </>
  )
}
