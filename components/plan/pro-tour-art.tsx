"use client"

import * as React from "react"
import { BaseQr, encodeData } from "simple-qrbtf"

import { cn } from "@/lib/utils"

/* One scene per Pro tour step, drawn from the real product's shapes with
   static sample data for a made-up brand. */

const HOST = "go.forma.io"

const CARD =
  "rounded-lg border border-border/70 bg-card shadow-float-sm text-left"

function DomainArt() {
  return (
    <div className="flex flex-col items-center gap-3">
      <div className="flex items-center gap-2.5 rounded-full border border-border/70 bg-card py-2 pr-4 pl-3 shadow-float-sm">
        <span className="grid size-5 place-items-center rounded-full bg-brand font-semibold text-white text-xs">
          f
        </span>
        <span className="font-mono text-sm">
          <span className="text-foreground">{HOST}</span>
          <span className="text-muted-foreground">/spring</span>
        </span>
      </div>
      <div className="flex items-center gap-3 font-mono text-muted-foreground text-xs">
        <span className="text-foreground/70">CNAME</span>
        <span>go</span>
        <span aria-hidden>→</span>
        <span>cname.spoo.me</span>
      </div>
    </div>
  )
}

function PreviewArt() {
  return (
    <div className={cn(CARD, "w-64 overflow-hidden")}>
      <div className="relative h-20 overflow-hidden bg-brand/10">
        <div className="absolute -right-4 -bottom-6 size-20 rounded-full bg-brand/25" />
        <div className="absolute top-4 left-5 h-2 w-16 rounded-full bg-brand/40" />
        <div className="absolute top-8 left-5 h-2 w-24 rounded-full bg-brand/20" />
      </div>
      <div className="space-y-0.5 px-3 py-2.5">
        <p className="font-mono text-muted-foreground text-xs">{HOST}</p>
        <p className="font-medium text-[13px] text-foreground">
          Forma spring collection
        </p>
        <p className="truncate text-muted-foreground text-xs">
          Twelve new pieces, made to be lived in.
        </p>
      </div>
    </div>
  )
}

function QrArt() {
  const svg = React.useMemo(
    () =>
      BaseQr({
        qrcode: encodeData({ text: `https://${HOST}/spring` }),
        otherColor: "#0a0a0a",
        posColor: "#0a0a0a",
      }),
    []
  )
  return (
    <div className="relative rounded-xl bg-white p-1.5 ring-1 ring-foreground/10">
      <div
        aria-hidden
        className="size-28 overflow-hidden [&_svg]:size-full [&_svg]:scale-[1.16]"
        dangerouslySetInnerHTML={{ __html: svg }}
      />
      <span className="absolute top-1/2 left-1/2 grid size-8 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-md bg-brand font-semibold text-sm text-white ring-4 ring-white">
        f
      </span>
    </div>
  )
}

const RULES: Array<[from: string, to: string]> = [
  ["IN", "forma.io/in"],
  ["US", "forma.io/us"],
  ["50%", "forma.io/spring-b"],
  ["Else", "forma.io/spring"],
]

function RoutingArt() {
  return (
    <div className={cn(CARD, "w-64 divide-y divide-border/60")}>
      {RULES.map(([from, to]) => (
        <div
          key={from}
          className="flex items-center gap-3 px-3 py-1.5 font-mono text-xs"
        >
          <span className="w-8 text-foreground">{from}</span>
          <span aria-hidden className="text-muted-foreground/60">
            →
          </span>
          <span className="truncate text-muted-foreground">{to}</span>
        </div>
      ))}
    </div>
  )
}

/* Weekday by hour, busiest at weekday lunch and evenings. */
const DAYS = ["M", "T", "W", "T", "F", "S", "S"]
function heat(day: number, hour: number): number {
  const weekend = day >= 5 ? 0.55 : 1
  const lunch = Math.exp(-((hour - 13) ** 2) / 6)
  const evening = Math.exp(-((hour - 20) ** 2) / 5)
  const night = hour < 7 ? 0.05 : 0.15
  return Math.min(1, (night + 0.7 * lunch + evening) * weekend)
}

function AnalyticsArt() {
  return (
    <div className={cn(CARD, "px-3 py-2.5")}>
      <div className="flex flex-col gap-[3px]">
        {DAYS.map((d, day) => (
          <div key={`${d}${day}`} className="flex items-center gap-[3px]">
            <span className="w-3 font-mono text-muted-foreground text-xs">
              {d}
            </span>
            {Array.from({ length: 24 }, (_, hour) => (
              <span
                key={hour}
                className="size-2 rounded-[2px] bg-brand"
                style={{ opacity: 0.08 + 0.92 * heat(day, hour) }}
              />
            ))}
          </div>
        ))}
      </div>
    </div>
  )
}

export const PRO_TOUR_ART = {
  domain: DomainArt,
  preview: PreviewArt,
  qr: QrArt,
  routing: RoutingArt,
  analytics: AnalyticsArt,
} as const

export function ProTourArt({ group }: { group: keyof typeof PRO_TOUR_ART }) {
  const Scene = PRO_TOUR_ART[group]
  return (
    <div className="flex h-44 items-center justify-center overflow-hidden rounded-xl border border-border/60 bg-[radial-gradient(var(--border)_1px,transparent_1px)] bg-muted/40 [background-size:14px_14px]">
      <div
        key={group}
        className="fade-in-0 slide-in-from-bottom-1 animate-in duration-300"
      >
        <Scene />
      </div>
    </div>
  )
}
