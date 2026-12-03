"use client"

import * as React from "react"

import { formatCount, formatPercent, pctChange } from "@/lib/format"
import { dimensionRowsOf, timeSeriesOf, type StatsResponse } from "@/lib/api"
import { statSparkline, type StatConfig } from "@/lib/analytics-layout"
import { STAT_META } from "@/components/dashboard/analytics/widget-meta"
import { InfoHint } from "@/components/dashboard/info-hint"
import { KpiCard } from "@/components/dashboard/kpi"
import { Panel } from "@/components/dashboard/section"
import { ScopeChip } from "@/components/dashboard/analytics/widget-shell"
import { Sparkline } from "@/components/dashboard/analytics/widgets/sparkline"
import {
  GaugeArc,
  OdometerValue,
} from "@/components/dashboard/analytics/widgets/stat-viz"

/**
 * One number as a widget. Grows a sparkline when the cell is tall enough —
 * more space means more data, not a bigger font.
 */
export function StatWidget({
  config,
  h,
  stats,
  prevStats,
  disjoint,
  rangeLabel,
  deltaLabel,
}: {
  config: StatConfig
  h: number
  stats?: StatsResponse
  prevStats?: StatsResponse
  /** Scope and board filters exclude each other — nothing to count. */
  disjoint?: boolean
  rangeLabel: string
  deltaLabel: string
}) {
  const meta = STAT_META[config.metric]
  // Header help sits after the scope chip; same glyph on every tile face.
  const hint = (
    <InfoHint label={`What ${meta.label} counts`}>{meta.hint}</InfoHint>
  )

  const value = React.useMemo(() => {
    if (!stats) return "–"
    // A loaded-but-empty range shows honest zeros, not dashes: siblings
    // (total/unique) already read 0, and every mainstream analytics
    // product renders rates over an empty window as 0%.
    switch (config.metric) {
      case "total_clicks":
        return formatCount(stats.summary.total_clicks)
      case "unique_clicks":
        return formatCount(stats.summary.unique_clicks)
      case "unique_rate":
        return formatPercent(stats.computed_metrics?.unique_click_rate ?? 0)
      case "clicks_per_visitor":
        return String(stats.computed_metrics?.average_clicks_per_visitor ?? 0)
      case "qr_scans":
        return formatCount(
          dimensionRowsOf(stats, "trigger").find((r) => r.value === "qr")
            ?.clicks ?? 0
        )
    }
  }, [stats, config.metric])

  const delta = React.useMemo(() => {
    if (!stats || !prevStats) return null
    if (config.metric === "total_clicks")
      return pctChange(
        stats.summary.total_clicks,
        prevStats.summary.total_clicks
      )
    if (config.metric === "unique_clicks")
      return pctChange(
        stats.summary.unique_clicks,
        prevStats.summary.unique_clicks
      )
    return null
  }, [stats, prevStats, config.metric])

  const points = React.useMemo(() => {
    if (!stats || !statSparkline(h)) return null
    const buckets = timeSeriesOf(stats)
    if (buckets.length < 2) return null
    switch (config.metric) {
      case "total_clicks":
        return buckets.map((b) => b.clicks)
      case "unique_clicks":
        return buckets.map((b) => b.unique_clicks)
      case "unique_rate":
        return buckets.map((b) => (b.clicks ? b.unique_clicks / b.clicks : 0))
      case "clicks_per_visitor":
        return buckets.map((b) =>
          b.unique_clicks ? b.clicks / b.unique_clicks : 0
        )
      // Scans have no per-bucket series in the shared query; no sparkline.
      case "qr_scans":
        return null
    }
  }, [stats, h, config.metric])

  // Same message the other widget kinds show for an impossible lens.
  if (disjoint) {
    return (
      <KpiCard
        className="h-full rounded-2xl"
        label={config.title ?? meta.label}
        badge={
          <>
            {config.scope && <ScopeChip scope={config.scope} />}
            {hint}
          </>
        }
        value="–"
        footer="scope excluded by board filters"
      />
    )
  }

  // Gauge face: percentage metrics only (normalize enforces it too).
  if (config.viz === "gauge" && config.metric === "unique_rate") {
    const rate = stats?.computed_metrics?.unique_click_rate
    const fraction = typeof rate === "number" ? rate / 100 : 0
    return (
      <Panel className="flex h-full flex-col rounded-2xl bg-shell">
        <div className="px-4 pt-3.5 pb-1">
          <div className="label-mono flex min-w-0 items-center gap-1.5 text-muted-foreground">
            <span className="truncate">{config.title ?? meta.label}</span>
            {config.scope && <ScopeChip scope={config.scope} />}
            {hint}
          </div>
        </div>
        <div className="min-h-0 flex-1 px-4 py-1.5">
          <GaugeArc fraction={fraction} label={value} />
        </div>
        <div className="flex h-8 items-center border-border/60 border-t bg-muted/30 px-4">
          <span className="text-[11px] text-muted-foreground/70">
            {meta.footer ?? rangeLabel}
          </span>
        </div>
      </Panel>
    )
  }

  return (
    <KpiCard
      className="h-full rounded-2xl"
      label={config.title ?? meta.label}
      badge={
        <>
          {config.scope && <ScopeChip scope={config.scope} />}
          {hint}
        </>
      }
      value={
        config.viz === "odometer" ? <OdometerValue value={value} /> : value
      }
      delta={delta}
      deltaLabel={deltaLabel}
      footer={meta.footer ?? rangeLabel}
      chart={points ? <Sparkline points={points} /> : undefined}
    />
  )
}
