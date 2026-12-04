"use client"

import * as React from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { parseAsString, parseAsStringLiteral, useQueryStates } from "nuqs"
import {
  Activity,
  ArrowUp,
  CalendarDays,
  Columns3,
  Crown,
  Download,
  Pause,
  Play,
  RotateCw,
  Clock,
} from "lucide-react"
import { toast } from "sonner"

import {
  CLICK_EXPORT_CAP,
  CLICK_FILTER_KEYS,
  type ClickExportFormat,
  type ClickFilterKey,
  type ClickFilters,
  type ClickRange,
  type ClickRow,
  exportClicks,
} from "@/lib/api"
import { FEATURE_COPY } from "@/lib/entitlements/copy"
import { useEntitlements, useFeatureGuard } from "@/hooks/use-entitlements"
import { useLiveClicks, type LiveConnection } from "@/hooks/use-live-clicks"
import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { Panel } from "@/components/dashboard/section"
import { FilterChip } from "@/components/dashboard/filter-chip"
import { countryName } from "@/components/dashboard/dim-icon"
import { PRO_BUTTON } from "@/components/plan/pro-mark"
import {
  formatRange,
  Timeline,
  type TimelineWindow,
  WINDOW_NAME,
  WINDOWS,
} from "@/components/dashboard/live/timeline"
import { FilterMenu } from "@/components/dashboard/live/filter-menu"
import { ClickTable } from "@/components/dashboard/live/click-table"
import {
  COLUMNS,
  type ColumnId,
  DEFAULT_COLUMNS,
  describeFilter,
  type LiveColumn,
} from "@/components/dashboard/live/columns"
import { sampleClick } from "@/components/dashboard/live/sample-clicks"

const LIVE_COPY = FEATURE_COPY.live_click_stream
const UPGRADE_HREF = "/upgrade?from=live_click_stream&return=/dashboard/live"

export default function LivePage() {
  const router = useRouter()
  const state = useFeatureGuard("live_click_stream", () =>
    router.replace("/dashboard")
  )
  const { settled } = useEntitlements()

  return (
    <div className="mx-auto w-full max-w-6xl">
      {state === "enabled" ? (
        <LiveView />
      ) : state === "locked" ? (
        <LockedView />
      ) : !settled ? (
        <Toolbar />
      ) : null}
    </div>
  )
}

/** The links page's toolbar shape: the window on the left, actions on the right. */
function Toolbar({
  lead,
  actions,
}: {
  lead?: React.ReactNode
  actions?: React.ReactNode
}) {
  return (
    <div className="flex min-h-9 flex-wrap items-center justify-between gap-x-4 gap-y-3">
      {lead}
      {actions && <div className="flex shrink-0 gap-2">{actions}</div>}
    </div>
  )
}

const STATUS: Record<LiveConnection, { text: string; busy: boolean } | null> = {
  connecting: { text: "connecting", busy: true },
  open: null,
  reconnecting: { text: "reconnecting", busy: true },
  ended: { text: "disconnected", busy: false },
  off: null,
}

const COLUMNS_KEY = "spoo:live:columns"

function savedColumns(): ColumnId[] {
  if (typeof window === "undefined") return DEFAULT_COLUMNS
  try {
    const saved: unknown = JSON.parse(
      localStorage.getItem(COLUMNS_KEY) ?? "null"
    )
    return Array.isArray(saved) ? (saved as ColumnId[]) : DEFAULT_COLUMNS
  } catch {
    return DEFAULT_COLUMNS
  }
}

function useColumns() {
  const [ids, setIds] = React.useState<ColumnId[]>(savedColumns)
  const update = (next: ColumnId[]) => {
    setIds(next)
    localStorage.setItem(COLUMNS_KEY, JSON.stringify(next))
  }
  const visible = COLUMNS.filter((c) => c.id === "time" || ids.includes(c.id))
  const toggle = (id: ColumnId, on: boolean) =>
    update(on ? [...ids, id] : ids.filter((x) => x !== id))
  return { visible, ids, toggle, reset: () => update(DEFAULT_COLUMNS) }
}

function ColumnsMenu({ ids, toggle, reset }: ReturnType<typeof useColumns>) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="outline">
          <Columns3 data-icon="inline-start" />
          Columns
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-52">
        {COLUMNS.filter((c) => c.id !== "time").map((c) => (
          <DropdownMenuCheckboxItem
            key={c.id}
            checked={ids.includes(c.id)}
            onSelect={(e) => e.preventDefault()}
            onCheckedChange={(on) => toggle(c.id, on)}
          >
            {c.label}
          </DropdownMenuCheckboxItem>
        ))}
        <DropdownMenuSeparator />
        <DropdownMenuItem onSelect={reset}>Reset to default</DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

function ExportMenu({
  filters,
  range,
}: {
  filters: ClickFilters
  range: ClickRange | null
}) {
  const [busy, setBusy] = React.useState(false)
  const run = async (format: ClickExportFormat) => {
    setBusy(true)
    try {
      const { blob, filename } = await exportClicks(format, filters, range)
      const url = URL.createObjectURL(blob)
      const a = document.createElement("a")
      a.href = url
      a.download = filename
      a.click()
      setTimeout(() => URL.revokeObjectURL(url), 1_000)
    } catch {
      toast.error("Couldn't export your clicks. Try again in a minute.")
    } finally {
      setBusy(false)
    }
  }
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="outline" disabled={busy}>
          <Download data-icon="inline-start" />
          {busy ? "Exporting" : "Export"}
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-60">
        <DropdownMenuLabel className="font-normal text-muted-foreground text-xs">
          Newest {CLICK_EXPORT_CAP.toLocaleString()} clicks
          {Object.keys(filters).length ? " matching your filters" : ""}
        </DropdownMenuLabel>
        <DropdownMenuItem onSelect={() => void run("csv")}>
          CSV
        </DropdownMenuItem>
        <DropdownMenuItem onSelect={() => void run("json")}>
          JSON
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

const FILTER_LABEL: Record<ClickFilterKey, string> = {
  link: "Short code",
  domain: "Domain",
  short_code: "Short code",
  country: "Country",
  city: "City",
  browser: "Browser",
  os: "OS",
  device: "Device",
  referrer: "Referrer",
  bot: "Bot",
  utm_source: "UTM source",
  utm_medium: "UTM medium",
  utm_campaign: "UTM campaign",
  variant: "Variant",
  trigger: "Via",
}

const filterParsers = Object.fromEntries(
  CLICK_FILTER_KEYS.map((k) => [k, parseAsString])
) as Record<ClickFilterKey, typeof parseAsString>

const viewParsers = {
  window: parseAsStringLiteral(
    Object.keys(WINDOWS) as TimelineWindow[]
  ).withDefault("15m"),
  from: parseAsString,
  to: parseAsString,
}

function WindowMenu({
  value,
  onChange,
}: {
  value: TimelineWindow
  onChange: (value: TimelineWindow) => void
}) {
  return (
    <DropdownMenu modal={false}>
      <DropdownMenuTrigger asChild>
        <Button variant="outline">
          <CalendarDays data-icon="inline-start" />
          {WINDOW_NAME[value]}
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="w-48">
        <DropdownMenuRadioGroup
          value={value}
          onValueChange={(v) => onChange(v as TimelineWindow)}
        >
          {(Object.keys(WINDOWS) as TimelineWindow[]).map((w) => (
            <DropdownMenuRadioItem key={w} value={w}>
              {WINDOW_NAME[w]}
            </DropdownMenuRadioItem>
          ))}
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

function LiveView() {
  const [query, setQuery] = useQueryStates(filterParsers)
  const [view, setView] = useQueryStates(viewParsers)
  const range = React.useMemo<ClickRange | null>(() => {
    if (!view.from || !view.to) return null
    const fromMs = Date.parse(view.from)
    const toMs = Date.parse(view.to)
    if (!Number.isFinite(fromMs) || !Number.isFinite(toMs) || fromMs >= toMs)
      return null
    return { from: view.from, to: view.to }
  }, [view.from, view.to])
  const [session, setSession] = React.useState(0)
  /** What each chip shows, captured from the cell that added the filter. */
  const [shown, setShown] = React.useState<
    Partial<Record<ClickFilterKey, { value: string; label: string }>>
  >({})
  const columns = useColumns()

  const filters = React.useMemo(() => {
    const out: ClickFilters = {}
    for (const k of CLICK_FILTER_KEYS) {
      const v = query[k]
      if (v !== null) out[k] = v
    }
    return out
  }, [query])

  const addFilter = (row: ClickRow, column: LiveColumn) => {
    if (!column.filter) return
    const value = column.filter.value(row)
    if (value === null) return
    setShown((s) => ({
      ...s,
      [column.filter!.key]: {
        value,
        label: describeFilter(row, column).value,
      },
    }))
    void setQuery({ [column.filter.key]: value })
  }
  const removeFilter = (key: ClickFilterKey) => {
    setShown((s) => {
      const next = { ...s }
      delete next[key]
      return next
    })
    void setQuery({ [key]: null })
  }
  const clearFilters = () => {
    setShown({})
    void setView({ from: null, to: null })
    void setQuery(
      Object.fromEntries(CLICK_FILTER_KEYS.map((k) => [k, null])) as Record<
        ClickFilterKey,
        null
      >
    )
  }

  return (
    <LiveStream
      key={`${JSON.stringify(filters)}:${session}`}
      filters={filters}
      window={view.window}
      onWindow={(w) => void setView({ window: w, from: null, to: null })}
      range={range}
      onRange={(r) =>
        void setView({ from: r?.from ?? null, to: r?.to ?? null })
      }
      shown={shown}
      columns={columns}
      onFilter={addFilter}
      onRemoveFilter={removeFilter}
      onClearFilters={clearFilters}
      reconnect={() => setSession((s) => s + 1)}
    />
  )
}

function LiveStream({
  filters,
  window: win,
  onWindow,
  range,
  onRange,
  shown,
  columns,
  onFilter,
  onRemoveFilter,
  onClearFilters,
  reconnect,
}: {
  filters: ClickFilters
  window: TimelineWindow
  onWindow: (window: TimelineWindow) => void
  range: ClickRange | null
  onRange: (range: ClickRange | null) => void
  shown: Partial<Record<ClickFilterKey, { value: string; label: string }>>
  columns: ReturnType<typeof useColumns>
  onFilter: (row: ClickRow, column: LiveColumn) => void
  onRemoveFilter: (key: ClickFilterKey) => void
  onClearFilters: () => void
  reconnect: () => void
}) {
  const { refresh } = useEntitlements()
  const live = useLiveClicks({
    filters,
    range,
    onEnded: (reason) => {
      if (reason === "plan_required") void refresh()
    },
  })
  const { rows, history, paused, setPaused } = live
  const active = CLICK_FILTER_KEYS.filter((k) => filters[k] !== undefined)
  const narrowed = active.length > 0 || range !== null

  const sentinel = React.useRef<HTMLDivElement>(null)
  const {
    hasNextPage,
    isFetchingNextPage,
    isFetchNextPageError,
    fetchNextPage,
  } = history
  React.useEffect(() => {
    const el = sentinel.current
    if (!el || !hasNextPage || isFetchNextPageError) return
    const io = new IntersectionObserver(
      ([entry]) => {
        if (
          entry.isIntersecting &&
          !isFetchingNextPage &&
          !isFetchNextPageError
        )
          void fetchNextPage()
      },
      { rootMargin: "400px" }
    )
    io.observe(el)
    return () => io.disconnect()
  }, [hasNextPage, isFetchingNextPage, isFetchNextPageError, fetchNextPage])

  const status = STATUS[live.conn]
  const loading = rows.length === 0 && history.isPending

  const chipValue = (k: ClickFilterKey) => {
    const v = filters[k] ?? ""
    if (shown[k] && shown[k].value === v) return shown[k].label
    if (k === "link" && rows[0]?.short_code) return rows[0].short_code
    if (k === "trigger") return v === "qr" ? "QR scan" : "Link"
    if (k === "variant") {
      if (!v) return "default"
      const n = Number(v)
      return Number.isInteger(n) && n >= 0 ? `variant ${n + 1}` : v
    }
    if (v) return k === "country" ? countryName(v) : v
    return k === "referrer" ? "direct" : k === "domain" ? "spoo.me" : "none"
  }

  /** Every row on screen matches the filter, so any of them can lend its icon. */
  const chipIcon = (k: ClickFilterKey) => {
    const column = COLUMNS.find((c) => c.filter?.key === k)
    const row = rows[0]
    return column && row ? column.cell(row)?.icon : undefined
  }

  return (
    <>
      <Toolbar
        lead={<WindowMenu value={win} onChange={onWindow} />}
        actions={
          <>
            <FilterMenu rows={live.rows} onFilter={onFilter} />
            <ColumnsMenu {...columns} />
            <ExportMenu filters={filters} range={range} />
            {live.conn === "off" ? null : live.conn === "ended" ? (
              <Button variant="outline" onClick={reconnect}>
                <RotateCw data-icon="inline-start" />
                Reconnect
              </Button>
            ) : (
              <Button variant="outline" onClick={() => setPaused(!paused)}>
                {paused ? (
                  <Play data-icon="inline-start" />
                ) : (
                  <Pause data-icon="inline-start" />
                )}
                {paused ? "Resume" : "Pause"}
              </Button>
            )}
          </>
        }
      />

      <Panel className="mt-4">
        <Timeline
          window={win}
          filters={filters}
          liveRows={live.rows.filter((r) => live.liveIds.has(r.click_id))}
          selection={range}
          onSelect={onRange}
          status={status}
        />
      </Panel>

      {(narrowed || live.held > 0) && (
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            {range && (
              <FilterChip
                label="Time"
                value={formatRange(range)}
                icon={
                  <Clock
                    className="size-3.5 text-muted-foreground"
                    strokeWidth={1.75}
                  />
                }
                onClear={() => onRange(null)}
              />
            )}
            {active.map((k) => (
              <FilterChip
                key={k}
                label={FILTER_LABEL[k]}
                value={chipValue(k)}
                icon={chipIcon(k)}
                onClear={() => onRemoveFilter(k)}
              />
            ))}
            {active.length + (range ? 1 : 0) > 1 && (
              <button
                type="button"
                onClick={onClearFilters}
                className="px-1 text-muted-foreground text-xs transition-colors duration-150 hover:text-foreground"
              >
                Clear all
              </button>
            )}
          </div>
          {live.held > 0 && (
            <Button variant="outline" onClick={() => setPaused(false)}>
              <ArrowUp data-icon="inline-start" />
              {live.held === 1
                ? "Show 1 new click"
                : `Show ${live.held} new clicks`}
            </Button>
          )}
        </div>
      )}

      <Panel className="mt-4">
        {loading ? (
          <ClickTable rows={[]} columns={columns.visible} loadingRows={10} />
        ) : history.isError && rows.length === 0 ? (
          <div className="flex flex-col items-center justify-center gap-3 py-14">
            <span className="text-[13px] text-muted-foreground">
              Couldn&apos;t load your clicks.
            </span>
            <Button variant="outline" onClick={() => history.refetch()}>
              Try again
            </Button>
          </div>
        ) : rows.length === 0 ? (
          <div className="flex flex-col items-center justify-center gap-1.5 px-6 py-14 text-center">
            <span className="font-medium text-[15px] text-foreground">
              {range
                ? "No clicks in this window"
                : active.length
                  ? "No clicks match these filters"
                  : "No clicks yet"}
            </span>
            <span className="max-w-sm text-[13px] text-muted-foreground">
              {range
                ? "Pick another stretch of the timeline, or clear the window."
                : active.length
                  ? "New clicks that match show up here as they happen."
                  : "Share one of your links. Each click shows up here within a second."}
            </span>
            <div className="mt-3">
              {narrowed ? (
                <Button variant="outline" onClick={onClearFilters}>
                  Clear filters
                </Button>
              ) : (
                <Button variant="outline" asChild>
                  <Link href="/dashboard/links">Go to links</Link>
                </Button>
              )}
            </div>
          </div>
        ) : (
          <>
            <ClickTable
              rows={rows}
              columns={columns.visible}
              fresh={live.liveIds}
              onFilter={onFilter}
              loadingRows={isFetchingNextPage ? 3 : 0}
            />
            <div ref={sentinel} />
            {isFetchNextPageError && (
              <div className="flex items-center justify-center gap-3 border-border/40 border-t py-4 text-[13px] text-muted-foreground">
                <span>Couldn&apos;t load older clicks.</span>
                <Button variant="outline" onClick={() => void fetchNextPage()}>
                  Try again
                </Button>
              </div>
            )}
            {!hasNextPage && history.isSuccess && (
              <div className="border-border/40 border-t py-4 text-center text-[13px] text-muted-foreground">
                That&apos;s every click{narrowed ? " that matches" : ""}.
              </div>
            )}
          </>
        )}
      </Panel>
    </>
  )
}

/* Sample rows land on the same timing a busy link would. */
const SAMPLE_START = 7
const SAMPLE_EVERY_MS = 2_600
/** Enough arrivals to show the stream moving, then it settles. */
const SAMPLE_ARRIVALS = 6

function useSampleStream() {
  const [n, setN] = React.useState(SAMPLE_START)
  React.useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return
    const id = setInterval(() => {
      setN((v) => {
        if (v + 1 >= SAMPLE_START + SAMPLE_ARRIVALS) clearInterval(id)
        return v + 1
      })
    }, SAMPLE_EVERY_MS)
    return () => clearInterval(id)
  }, [])
  const rows = React.useMemo(
    () =>
      Array.from({ length: SAMPLE_START }, (_, i) =>
        sampleClick(n - i, i * 9 + 2)
      ),
    [n]
  )
  const fresh = React.useMemo(
    () => new Set(n > SAMPLE_START ? [`sample-${n}`] : []),
    [n]
  )
  return { rows, fresh }
}

const SAMPLE_COLUMNS = COLUMNS.filter((c) => DEFAULT_COLUMNS.includes(c.id))

function LockedView() {
  const sample = useSampleStream()
  return (
    <>
      <Panel>
        <div
          aria-hidden
          className="pointer-events-none select-none [mask-image:linear-gradient(to_bottom,black_30%,transparent_95%)]"
        >
          <ClickTable
            rows={sample.rows}
            columns={SAMPLE_COLUMNS}
            fresh={sample.fresh}
          />
        </div>
        <div className="flex flex-col items-center px-6 pt-4 pb-10 text-center">
          <span className="mb-3 flex size-9 items-center justify-center rounded-lg border border-border/60 bg-card shadow-[inset_0_1px_0_rgba(255,255,255,0.04)]">
            <Activity className="size-4 text-foreground" strokeWidth={1.75} />
          </span>
          <span className="font-medium text-[15px] text-foreground">
            {LIVE_COPY.title}
          </span>
          <span className="mt-1 max-w-sm text-[13px] text-muted-foreground">
            {LIVE_COPY.blurb}
          </span>
          <Button asChild className={`mt-4 ${PRO_BUTTON}`}>
            <Link href={UPGRADE_HREF}>
              <Crown data-icon="inline-start" />
              Upgrade to Pro
            </Link>
          </Button>
        </div>
      </Panel>
    </>
  )
}
