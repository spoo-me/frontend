"use client"

import * as React from "react"
import { CalendarDays, Check, Crown } from "lucide-react"
import type { DateRange } from "react-day-picker"

import { cn } from "@/lib/utils"
import { useLimit } from "@/hooks/use-entitlements"
import { Button } from "@/components/ui/button"
import { PRO_BUTTON, ProMark } from "@/components/plan/pro-mark"
import { UpsellDialog } from "@/components/plan/upsell-dialog"
import { Calendar } from "@/components/ui/calendar"
import { Input } from "@/components/ui/input"
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover"
import {
  humanize,
  parseExpression,
  presetRange,
  PRESETS,
  toLocalInput,
  type TimeRange,
} from "@/components/dashboard/analytics/time-range"

/**
 * The ref-27 (Cloudflare) time-range control: three modalities editing one
 * draft — parse box / calendar + presets / start-end inputs — committed by
 * Apply. Trigger shows the humanized applied value. Ranges that start before
 * the plan's analytics window are never clamped quietly: they carry the Pro
 * mark and open the upsell instead of applying.
 */

/**
 * Editable "YYYY-MM-DD HH:mm" text field. The calendar above owns date
 * picking; this is for precise text entry, so it never opens the native
 * datetime popup. Commits on blur or Enter, reverts on invalid input.
 */
function DateTimeText({
  label,
  value,
  onCommit,
}: {
  label: string
  value: Date | null
  onCommit: (d: Date) => void
}) {
  const fmt = (d: Date | null) => (d ? toLocalInput(d).replace("T", " ") : "")
  const [raw, setRaw] = React.useState(fmt(value))
  const time = value?.getTime() ?? null
  React.useEffect(() => {
    setRaw(time === null ? "" : fmt(new Date(time)))
  }, [time])

  const commit = (next: string) => {
    const t = next.trim()
    if (!t) return setRaw(fmt(value))
    const d = new Date(t.replace(" ", "T"))
    if (!isNaN(d.getTime())) onCommit(d)
    else setRaw(fmt(value))
  }

  return (
    <label className="flex flex-col gap-1.5">
      <span className="font-medium text-muted-foreground text-xs">{label}</span>
      <Input
        value={raw}
        onChange={(e) => setRaw(e.target.value)}
        onBlur={(e) => commit(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter") commit(e.currentTarget.value)
        }}
        placeholder="2026-01-01 00:00"
        spellCheck={false}
        className="px-3 tabular-nums"
      />
    </label>
  )
}
export function TimeRangePicker({
  value,
  onApply,
  onClear,
  placeholder,
}: {
  /** Null = unset (only when clearable via onClear + placeholder). */
  value: TimeRange | null
  onApply: (range: TimeRange) => void
  onClear?: () => void
  placeholder?: string
}) {
  const [open, setOpen] = React.useState(false)
  const [upsellOpen, setUpsellOpen] = React.useState(false)
  // Null draft = nothing selected yet; the popover must not pretend a range
  // is active when the applied value is "all time".
  const [draft, setDraft] = React.useState<TimeRange | null>(value)
  const [expr, setExpr] = React.useState("")
  const parsed = expr ? parseExpression(expr) : null

  // The plan window; 0 means the plan is not known yet, so nothing is marked.
  // Anchor `now` when the popover opens and floor to start-of-day so the
  // "Last 90 days" preset and minute-truncated URL ranges never falsely trip.
  const windowDays = useLimit("analytics_window_days")
  const [anchorNow, setAnchorNow] = React.useState(() => Date.now())
  const windowStart = React.useMemo(() => {
    if (windowDays.unlimited || windowDays.max === 0) return null
    const d = new Date(anchorNow - windowDays.max * 86_400_000)
    d.setHours(0, 0, 0, 0)
    return d
  }, [anchorNow, windowDays.unlimited, windowDays.max])
  const beforeWindow = (d: Date) => windowStart !== null && d < windowStart

  React.useEffect(() => {
    if (open) {
      setAnchorNow(Date.now())
      setDraft(value)
      setExpr("")
    }
  }, [open, value])

  const effective = parsed ?? draft

  const gated = effective !== null && beforeWindow(effective.from)
  const apply = () => {
    if (!effective) return
    if (gated) {
      setUpsellOpen(true)
      return
    }
    onApply(effective)
    setOpen(false)
  }

  const calendarRange: DateRange | undefined = effective
    ? { from: effective.from, to: effective.to }
    : undefined
  const tz = Intl.DateTimeFormat().resolvedOptions().timeZone

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          variant="outline"
          className={cn(!value && "text-muted-foreground")}
        >
          <CalendarDays data-icon="inline-start" />
          {value ? humanize(value) : placeholder}
        </Button>
      </PopoverTrigger>
      <PopoverContent
        align="start"
        className="w-auto max-w-[calc(100vw-2rem)] p-0"
      >
        {/* Parse box — borderless, directly on the surface; the
            resolved-range hint rides inline so the row never changes height */}
        {/* Focus can leave this input for the calendar and presets and come
            back, so the divider carries the indicator (same hue, one step up
            from the hairline). The cmdk filter never loses focus, so it
            deliberately has no focus state at all. */}
        <div className="flex items-center gap-3 border-border/60 border-b px-4 transition-colors focus-within:border-border">
          <input
            autoFocus
            aria-label="Custom time range"
            value={expr}
            onChange={(e) => setExpr(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && parsed) apply()
            }}
            placeholder="Custom range: 3h, last 7 days, now-3d to now-1d…"
            spellCheck={false}
            autoComplete="off"
            className="h-11 min-w-0 flex-1 bg-transparent text-sm outline-none placeholder:text-muted-foreground/60"
          />
          {expr && (
            <span
              className={cn(
                "shrink-0 text-xs",
                parsed ? "text-muted-foreground" : "text-destructive"
              )}
            >
              {parsed ? `→ ${humanize(parsed)}` : "can't parse that yet"}
            </span>
          )}
        </div>

        {/* Calendar sized to content; preset rail takes the remainder.
            Below sm the pair can't share a row (calendar + 11rem rail beats
            the viewport), so the rail becomes a wrapping chip row under the
            calendar instead of clipping off-screen. */}
        <div className="flex max-sm:flex-col">
          <div className="flex-1 border-border/60 p-3 max-sm:border-b sm:border-r">
            <div className="relative w-full">
              <Calendar
                mode="range"
                numberOfMonths={1}
                className="w-full p-1"
                classNames={{
                  month: "flex w-full flex-col gap-3",
                  month_caption: "flex h-7 items-center pl-1",
                  nav: "absolute top-1 right-1 flex items-center gap-1",
                  weekdays: "flex justify-between",
                  week: "mt-1.5 flex w-full justify-between",
                }}
                selected={calendarRange}
                defaultMonth={effective?.from}
                modifiers={{ pro: windowStart ? { before: windowStart } : [] }}
                modifiersClassNames={{ pro: "text-muted-foreground/60" }}
                components={{
                  // `day` is pulled out so only DOM props reach the button.
                  // eslint-disable-next-line @typescript-eslint/no-unused-vars
                  DayButton: ({ day, modifiers, children, ...rest }) => (
                    <button {...rest}>
                      {modifiers.pro ? (
                        <span className="flex flex-col items-center gap-px">
                          <span className="text-xs leading-none">
                            {children}
                          </span>
                          <ProMark size="xs" />
                        </span>
                      ) : (
                        children
                      )}
                    </button>
                  ),
                }}
                onSelect={(r) => {
                  if (!r?.from) return
                  if (beforeWindow(r.from)) {
                    setUpsellOpen(true)
                    return
                  }
                  const to = r.to ?? r.from
                  setExpr("")
                  setDraft({
                    from: new Date(new Date(r.from).setHours(0, 0, 0, 0)),
                    to: new Date(
                      Math.min(
                        new Date(to).setHours(23, 59, 59, 999),
                        Date.now()
                      )
                    ),
                  })
                }}
              />
            </div>
          </div>
          <div className="flex shrink-0 flex-col gap-0.5 p-2 max-sm:flex-row max-sm:flex-wrap max-sm:gap-1.5 sm:w-44">
            {PRESETS.map((p) => {
              const active = effective?.preset === p.token
              const pro = beforeWindow(p.from(new Date(anchorNow)))
              return (
                <button
                  key={p.token}
                  type="button"
                  onClick={() => {
                    if (pro) {
                      setUpsellOpen(true)
                      return
                    }
                    setExpr("")
                    setDraft(presetRange(p.token)!)
                  }}
                  className={cn(
                    "flex h-9 cursor-pointer select-none items-center justify-between gap-2 rounded-md px-2.5 text-left text-sm transition-colors duration-150 max-sm:h-8 max-sm:border sm:w-full",
                    active
                      ? "bg-accent font-medium text-foreground max-sm:border-border"
                      : "text-muted-foreground hover:bg-accent/60 hover:text-foreground max-sm:border-border/60"
                  )}
                >
                  {p.label}
                  {pro ? (
                    <ProMark />
                  ) : (
                    active && <Check className="size-3.5 shrink-0" />
                  )}
                </button>
              )
            })}
          </div>
        </div>

        {/* Start / End + footer */}
        <div className="grid grid-cols-2 gap-3 border-border/60 border-t px-4 py-3.5">
          <DateTimeText
            label="Start"
            value={effective?.from ?? null}
            onCommit={(d) => {
              setExpr("")
              setDraft({ from: d, to: effective?.to ?? new Date() })
            }}
          />
          <DateTimeText
            label="End"
            value={effective?.to ?? null}
            onCommit={(d) => {
              setExpr("")
              setDraft({
                from:
                  effective?.from ?? new Date(new Date(d).setHours(0, 0, 0, 0)),
                to: d,
              })
            }}
          />
        </div>
        <div className="flex items-center justify-between border-border/60 border-t px-4 py-3">
          <span className="text-muted-foreground text-xs">{tz}</span>
          <span className="flex items-center gap-1.5">
            {onClear && value && (
              <Button
                variant="ghost"
                onClick={() => {
                  onClear()
                  setOpen(false)
                }}
              >
                Clear
              </Button>
            )}
            <Button
              onClick={apply}
              disabled={!effective || effective.from >= effective.to}
              className={cn(gated && PRO_BUTTON)}
            >
              {gated && <Crown data-icon="inline-start" />}
              Apply
            </Button>
          </span>
        </div>
        <UpsellDialog
          trigger={{ kind: "limit", limit: "analytics_window_days" }}
          open={upsellOpen}
          onOpenChange={setUpsellOpen}
        />
      </PopoverContent>
    </Popover>
  )
}
