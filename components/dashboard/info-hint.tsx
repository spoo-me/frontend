"use client"

import { CircleHelp } from "lucide-react"

import { cn } from "@/lib/utils"
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip"

/**
 * The one help-icon tooltip: a quiet `?` glyph that explains behavior on hover
 * or keyboard focus. Sits next to modal titles and field labels without
 * shifting them (size-5 hit target, size-3.5 glyph, muted at rest).
 * Marked with `data-info-hint` so DialogContent skips it on initial auto-focus
 * while keeping it reachable in normal keyboard Tab order.
 */
export function InfoHint({
  children,
  label = "More info",
  className,
}: {
  /** The tooltip copy: one dry sentence about behavior, not the widget. */
  children: React.ReactNode
  /** Accessible name for the trigger. */
  label?: string
  className?: string
}) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <button
          type="button"
          data-info-hint=""
          aria-label={label}
          className={cn(
            "inline-flex size-5 shrink-0 cursor-help items-center justify-center rounded-full text-muted-foreground/65 transition-colors duration-150 hover:text-foreground focus-visible:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/50",
            className
          )}
        >
          <CircleHelp className="size-3.5" strokeWidth={1.75} />
        </button>
      </TooltipTrigger>
      <TooltipContent>{children}</TooltipContent>
    </Tooltip>
  )
}
