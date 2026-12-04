"use client"

import * as React from "react"
import { motion } from "motion/react"

import { cn } from "@/lib/utils"
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip"

export type SegmentedOption<T extends string> = {
  value: T
  label?: string
  icon?: React.ElementType
  ariaLabel?: string
  tooltip?: string
}

/**
 * The one segmented control (card headers, view toggles, metric switches).
 * Active state is a pill that SLIDES between options (layout animation,
 * 200ms ease-out) instead of teleporting.
 */
export function Segmented<T extends string>({
  value,
  onChange,
  options,
  size = "sm",
  className,
}: {
  value: T
  onChange: (value: T) => void
  options: Array<SegmentedOption<T>>
  size?: "sm" | "md"
  className?: string
}) {
  const id = React.useId()
  const md = size === "md"
  return (
    <span
      role="radiogroup"
      className={cn(
        "flex items-center rounded-lg border border-border/60 bg-muted/40 p-0.5",
        md ? "h-10" : "h-7",
        className
      )}
    >
      {options.map((opt) => {
        const active = value === opt.value
        const Icon = opt.icon
        const button = (
          <button
            key={opt.value}
            type="button"
            role="radio"
            aria-checked={active}
            aria-label={opt.ariaLabel ?? opt.label ?? opt.value}
            onClick={() => onChange(opt.value)}
            className={cn(
              "relative flex cursor-pointer items-center justify-center rounded-md font-mono text-[11px] transition-colors duration-150",
              md ? "h-[34px]" : "h-6",
              Icon && !opt.label
                ? md
                  ? "w-9"
                  : "w-7"
                : md
                  ? "px-2.5"
                  : "px-2",
              active
                ? "text-foreground"
                : "text-muted-foreground hover:text-foreground"
            )}
          >
            {active && (
              <motion.span
                layoutId={`segmented-${id}`}
                transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
                className="absolute inset-0 rounded-md border border-border/60 bg-card"
              />
            )}
            <span className="relative flex items-center gap-1">
              {Icon && (
                <Icon
                  className={md ? "size-4" : "size-3.5"}
                  strokeWidth={1.75}
                />
              )}
              {opt.label}
            </span>
          </button>
        )
        if (!opt.tooltip) return button
        return (
          <Tooltip key={opt.value}>
            <TooltipTrigger asChild>{button}</TooltipTrigger>
            <TooltipContent>{opt.tooltip}</TooltipContent>
          </Tooltip>
        )
      })}
    </span>
  )
}
