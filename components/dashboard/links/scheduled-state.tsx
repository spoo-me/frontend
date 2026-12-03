"use client"

import { StatusPill } from "@/components/dashboard/status-pill"
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip"

export function formatGoLive(unixSeconds: number): string {
  const d = new Date(unixSeconds * 1000)
  const sameYear = d.getFullYear() === new Date().getFullYear()
  return d.toLocaleString(undefined, {
    month: "short",
    day: "numeric",
    ...(sameYear ? {} : { year: "numeric" }),
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  })
}

export function ScheduledState({
  startsAt,
  className,
}: {
  startsAt: number
  className?: string
}) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <span className="inline-flex">
          <StatusPill status="SCHEDULED" className={className} />
        </span>
      </TooltipTrigger>
      <TooltipContent>Starts {formatGoLive(startsAt)}</TooltipContent>
    </Tooltip>
  )
}
