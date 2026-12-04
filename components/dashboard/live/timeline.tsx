"use client"

import * as React from "react"
import { useQuery } from "@tanstack/react-query"
import { Loader2 } from "lucide-react"

import {
  type ClickBucket,
  type ClickFilters,
  type ClickRange,
  type ClickRow,
  getClickHistogram,
} from "@/lib/api"
import { cn } from "@/lib/utils"
import { useAuth } from "@/components/auth/auth-context"
import { formatClickTime } from "@/components/dashboard/live/columns"
import { formatCount } from "@/lib/format"

export const WINDOWS = {
  "15m": 15 * 60_000,
  "1h": 60 * 60_000,
  "6h": 6 * 60 * 60_000,
  "24h": 24 * 60 * 60_000,
  "7d": 7 * 24 * 60 * 60_000,
} as const

export type TimelineWindow = keyof typeof WINDOWS

export const WINDOW_NAME: Record<TimelineWindow, string> = {
  "15m": "Last 15 minutes",
  "1h": "Last hour",
  "6h": "Last 6 hours",
  "24h": "Last 24 hours",
  "7d": "Last 7 days",
}

const WINDOW_LABEL: Record<TimelineWindow, string> = {
  "15m": "in the last 15 minutes",
  "1h": "in the last hour",
  "6h": "in the last 6 hours",
  "24h": "in the last 24 hours",
  "7d": "in the last 7 days",
}

const BUCKETS = 90

const timeFmt = new Intl.DateTimeFormat(undefined, {
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
})
const timeSecFmt = new Intl.DateTimeFormat(undefined, {
  hour: "2-digit",
  minute: "2-digit",
  second: "2-digit",
  hourCycle: "h23",
})
const dayFmt = new Intl.DateTimeFormat(undefined, {
  month: "short",
  day: "numeric",
})

export function formatRange(range: ClickRange) {
  const from = new Date(range.from)
  const to = new Date(range.to)
  const fromMs = from.getTime()
  const toMs = to.getTime()
  if (!Number.isFinite(fromMs) || !Number.isFinite(toMs)) return "selected time"
  const showSeconds =
    toMs - fromMs < 60_000 || from.getSeconds() !== 0 || to.getSeconds() !== 0
  const fmt = showSeconds ? timeSecFmt : timeFmt
  const sameDay = from.toDateString() === to.toDateString()
  return sameDay
    ? `${dayFmt.format(from)} ${fmt.format(from)} to ${fmt.format(to)}`
    : `${dayFmt.format(from)} ${fmt.format(from)} to ${dayFmt.format(to)} ${fmt.format(to)}`
}

/**
 * Click volume over the chosen window, humans and bots stacked. Clicks that
 * arrive over the stream after the counts were read are added to the newest
 * bar. Drag across bars to pick a window for the table.
 */
export function Timeline({
  window: win,
  filters,
  liveRows,
  selection,
  onSelect,
  status,
}: {
  window: TimelineWindow
  filters: ClickFilters
  liveRows: ClickRow[]
  selection: ClickRange | null
  onSelect: (range: ClickRange) => void
  /** Why new clicks may be missing; busy while the stream is retrying. */
  status?: { text: string; busy: boolean } | null
}) {
  const { user } = useAuth()
  const histogram = useQuery({
    queryKey: ["click-histogram", user?.id ?? null, filters, win],
    queryFn: () => {
      const from = new Date(Date.now() - WINDOWS[win])
      return getClickHistogram({
        range: { from: from.toISOString() },
        filters,
        buckets: BUCKETS,
      })
    },
    refetchInterval: 60_000,
    refetchOnWindowFocus: false,
  })

  const data = histogram.data
  const buckets = React.useMemo(() => {
    if (!data) return null
    const step = data.interval_seconds * 1_000
    if (step <= 0) return data.buckets.map((b) => ({ ...b }))
    const read = new Date(data.to).getTime()
    const out = data.buckets.map((b) => ({ ...b }))
    if (!out.length) return out
    const start = new Date(out[0].t).getTime()
    const maxIndex = out.length + data.buckets.length
    for (const row of liveRows) {
      const at = new Date(row.clicked_at).getTime()
      if (!Number.isFinite(at) || at < read) continue
      const i = Math.floor((at - start) / step)
      if (i < 0 || i >= maxIndex) continue
      while (i >= out.length)
        out.push({
          t: new Date(start + out.length * step).toISOString(),
          total: 0,
          bots: 0,
        })
      out[i].total += 1
      if (row.bot_name) out[i].bots += 1
    }
    return out.slice(out.length - data.buckets.length)
  }, [data, liveRows])

  const step = (data?.interval_seconds ?? 0) * 1_000
  const from = selection ? new Date(selection.from).getTime() : -Infinity
  const to = selection ? new Date(selection.to).getTime() : Infinity
  const selectionInWindow =
    !selection ||
    !buckets?.length ||
    (to > new Date(buckets[0].t).getTime() &&
      from < new Date(buckets[buckets.length - 1].t).getTime() + step)
  const total =
    buckets?.reduce((n, b) => {
      const t = new Date(b.t).getTime()
      return t + step > from && t < to ? n + b.total : n
    }, 0) ?? 0

  return (
    <div className="px-5 pt-4 pb-3">
      <div className="flex items-baseline gap-2 text-[13px] text-muted-foreground">
        {selection && !selectionInWindow ? (
          <span>Showing {formatRange(selection)}</span>
        ) : (
          <>
            <span className="font-medium font-mono text-foreground text-sm tabular-nums">
              {data ? formatCount(total) : "0"}
            </span>
            {total === 1 ? "click" : "clicks"}{" "}
            {selection ? `from ${formatRange(selection)}` : WINDOW_LABEL[win]}
          </>
        )}
        {status && (
          <span className="ml-auto flex items-center gap-1.5 self-center font-mono text-xs">
            {status.busy && <Loader2 className="size-3 animate-spin" />}
            {status.text}
          </span>
        )}
      </div>
      {histogram.isError && !data ? (
        <div className="mt-3 flex h-16 items-center justify-between rounded-md border border-border/50 px-4 text-[13px] text-muted-foreground">
          <span>Couldn&apos;t load timeline.</span>
          <button
            type="button"
            onClick={() => void histogram.refetch()}
            className="text-foreground underline-offset-4 hover:underline"
          >
            Retry
          </button>
        </div>
      ) : buckets && buckets.length > 0 && data ? (
        <Bars
          buckets={buckets}
          stepMs={data.interval_seconds * 1_000}
          windowMs={WINDOWS[win]}
          selection={selection}
          onSelect={onSelect}
        />
      ) : (
        <div className="mt-3 h-16 animate-pulse rounded-md bg-muted/50" />
      )}
    </div>
  )
}

function Bars({
  buckets,
  stepMs,
  windowMs,
  selection,
  onSelect,
}: {
  buckets: ClickBucket[]
  stepMs: number
  windowMs: number
  selection: ClickRange | null
  onSelect: (range: ClickRange) => void
}) {
  const [hover, setHover] = React.useState<number | null>(null)
  const [drag, setDrag] = React.useState<{ a: number; b: number } | null>(null)
  const ref = React.useRef<HTMLDivElement>(null)
  const peak = Math.max(4, ...buckets.map((b) => b.total))
  const start = new Date(buckets[0].t).getTime()

  const indexAt = (clientX: number) => {
    const el = ref.current
    if (!el) return 0
    const rect = el.getBoundingClientRect()
    const i = Math.floor(((clientX - rect.left) / rect.width) * buckets.length)
    return Math.max(0, Math.min(buckets.length - 1, i))
  }

  const inSelection = (i: number) => {
    if (drag)
      return i >= Math.min(drag.a, drag.b) && i <= Math.max(drag.a, drag.b)
    if (!selection) return false
    const t = start + i * stepMs
    return (
      t + stepMs > new Date(selection.from).getTime() &&
      t < new Date(selection.to).getTime()
    )
  }
  const dimmed = drag !== null || selection !== null
  const band = (() => {
    if (drag) return [Math.min(drag.a, drag.b), Math.max(drag.a, drag.b) + 1]
    if (!selection) return null
    const lo = (new Date(selection.from).getTime() - start) / stepMs
    const hi = (new Date(selection.to).getTime() - start) / stepMs
    if (hi <= 0 || lo >= buckets.length) return null
    return [Math.max(0, lo), Math.min(buckets.length, hi)]
  })()

  const finish = () => {
    if (!drag) return
    const lo = Math.min(drag.a, drag.b)
    const hi = Math.max(drag.a, drag.b)
    setDrag(null)
    onSelect({
      from: new Date(start + lo * stepMs).toISOString(),
      to: new Date(start + (hi + 1) * stepMs).toISOString(),
    })
  }

  const ticks = 6
  const showDay = windowMs > 24 * 60 * 60_000
  const shown = hover ?? null
  const b = shown !== null ? buckets[shown] : null

  return (
    <div className="mt-3">
      <div className="relative">
        <div
          ref={ref}
          tabIndex={0}
          role="application"
          aria-label="Clicks over time. Drag across bars or use arrow keys and Enter to pick a window."
          className="relative flex h-16 cursor-crosshair touch-none select-none items-end gap-px border-border/60 border-b focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
          onKeyDown={(e) => {
            if (e.key === "ArrowLeft" || e.key === "ArrowRight") {
              e.preventDefault()
              const delta = e.key === "ArrowRight" ? 1 : -1
              setHover((prev) => {
                const base = prev ?? (delta > 0 ? 0 : buckets.length - 1)
                return Math.max(0, Math.min(buckets.length - 1, base + delta))
              })
            } else if ((e.key === "Enter" || e.key === " ") && hover !== null) {
              e.preventDefault()
              onSelect({
                from: new Date(start + hover * stepMs).toISOString(),
                to: new Date(start + (hover + 1) * stepMs).toISOString(),
              })
            }
          }}
          onBlur={() => {
            if (!drag) setHover(null)
          }}
          onPointerDown={(e) => {
            if (e.button !== 0) return
            e.currentTarget.setPointerCapture(e.pointerId)
            const i = indexAt(e.clientX)
            setDrag({ a: i, b: i })
          }}
          onPointerMove={(e) => {
            const i = indexAt(e.clientX)
            setHover(i)
            if (drag) setDrag({ ...drag, b: i })
          }}
          onPointerUp={finish}
          onPointerCancel={() => setDrag(null)}
          onPointerLeave={() => {
            if (!drag) setHover(null)
          }}
        >
          {band && (
            <span
              aria-hidden
              className="pointer-events-none absolute inset-y-0 border-foreground/30 border-x bg-foreground/[0.06]"
              style={{
                left: `${(band[0] / buckets.length) * 100}%`,
                width: `${((band[1] - band[0]) / buckets.length) * 100}%`,
              }}
            />
          )}
          {buckets.map((bk, i) => {
            const humans = bk.total - bk.bots
            const on = inSelection(i)
            return (
              <div
                key={bk.t}
                className={cn(
                  "relative flex h-full flex-1 flex-col justify-end",
                  hover === i && "bg-foreground/[0.04]"
                )}
              >
                {bk.total > 0 && (
                  <div
                    className="flex w-full flex-col overflow-hidden rounded-t-[5px] [corner-shape:squircle]"
                    style={{ height: `${(bk.total / peak) * 100}%` }}
                  >
                    {bk.bots > 0 && (
                      <span
                        className={cn(
                          "w-full shrink-0 transition-colors duration-150",
                          on || !dimmed
                            ? "bg-foreground/20"
                            : "bg-foreground/[0.07]"
                        )}
                        style={{ height: `${(bk.bots / bk.total) * 100}%` }}
                      />
                    )}
                    {humans > 0 && (
                      <span
                        className={cn(
                          "w-full flex-1 transition-colors duration-150",
                          on || !dimmed
                            ? hover === i
                              ? "bg-foreground"
                              : "bg-foreground/85"
                            : "bg-foreground/15"
                        )}
                      />
                    )}
                  </div>
                )}
              </div>
            )
          })}
        </div>
        {b && (
          <div
            className="pointer-events-none absolute top-0 z-10 whitespace-nowrap rounded-lg border border-border/60 bg-popover px-2.5 py-1.5 text-[13px] text-popover-foreground shadow-[0_8px_24px_-8px_rgb(0_0_0/0.5)]"
            style={{
              left: `${((shown as number) + 0.5) * (100 / buckets.length)}%`,
              transform: `translateX(${(shown as number) < buckets.length / 2 ? "8px" : "calc(-100% - 8px)"})`,
            }}
          >
            <div className="font-mono text-muted-foreground text-xs tabular-nums">
              {formatClickTime(b.t)}
            </div>
            <div className="mt-0.5">
              <span className="font-mono tabular-nums">{b.total}</span>{" "}
              {b.total === 1 ? "click" : "clicks"}
              {b.bots > 0 && (
                <span className="text-muted-foreground">
                  , <span className="font-mono tabular-nums">{b.bots}</span>{" "}
                  from bots
                </span>
              )}
            </div>
          </div>
        )}
      </div>
      <div className="relative mt-1.5 h-4 font-mono text-muted-foreground text-xs tabular-nums">
        {Array.from({ length: ticks }, (_, k) => {
          const i = Math.round((k / (ticks - 1)) * (buckets.length - 1))
          const at = new Date(start + i * stepMs)
          return (
            <span
              key={k}
              className="absolute"
              style={{
                left: `${(i / buckets.length) * 100}%`,
                transform:
                  k === 0
                    ? "none"
                    : k === ticks - 1
                      ? "translateX(-100%)"
                      : "translateX(-50%)",
              }}
            >
              {showDay
                ? `${dayFmt.format(at)} ${timeFmt.format(at)}`
                : timeFmt.format(at)}
            </span>
          )
        })}
      </div>
    </div>
  )
}
