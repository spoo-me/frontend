import { authedFetch, parse } from "./client"

/** One click as the live stream, the history and the export all send it. Never carries the visitor IP. */
export type ClickRow = {
  click_id: string
  clicked_at: string
  short_code: string
  url_id: string
  /** null for the default spoo.me domain. */
  domain: string | null
  country: string
  city: string
  browser: string
  os: string
  device: string | null
  referrer: string | null
  bot_name: string | null
  utm_source: string | null
  utm_medium: string | null
  utm_campaign: string | null
  variant_index: number | null
  /** How the click arrived; older backends omit it. */
  trigger?: "link" | "qr"
  redirect_ms: number | null
  /** Where the visitor was sent, after geo and A/B rules. null on clicks recorded before it was stored. */
  destination: string | null
}

export type ClickPage = { clicks: ClickRow[]; next_cursor: string | null }

export const CLICK_FILTER_KEYS = [
  "link",
  "domain",
  "short_code",
  "country",
  "city",
  "browser",
  "os",
  "device",
  "referrer",
  "bot",
  "utm_source",
  "utm_medium",
  "utm_campaign",
  "variant",
  "trigger",
] as const

export type ClickFilterKey = (typeof CLICK_FILTER_KEYS)[number]

/** An empty string matches clicks where the field is unset: direct traffic, the default domain, humans. */
export type ClickFilters = Partial<Record<ClickFilterKey, string>>

function filterParams(filters: ClickFilters, extra?: Record<string, string>) {
  const q = new URLSearchParams(extra)
  for (const key of CLICK_FILTER_KEYS) {
    const value = filters[key]
    if (value !== undefined) q.set(key, value)
  }
  return q
}

/** A closed-open window of click time, ISO 8601. */
export type ClickRange = { from: string; to: string }

function rangeParams(
  q: URLSearchParams,
  range?: { from: string; to?: string } | null
) {
  if (!range) return q
  q.set("from", range.from)
  if (range.to) q.set("to", range.to)
  return q
}

export function getClicks(input: {
  limit?: number
  before?: string | null
  filters: ClickFilters
  range?: ClickRange | null
}) {
  const q = rangeParams(
    filterParams(input.filters, { limit: String(input.limit ?? 50) }),
    input.range
  )
  if (input.before) q.set("before", input.before)
  return authedFetch(`/api/v1/clicks?${q}`, { method: "GET" }).then((r) =>
    parse<ClickPage>(r)
  )
}

export function liveClicksUrl(filters: ClickFilters) {
  const q = filterParams(filters).toString()
  return q ? `/api/v1/clicks/live?${q}` : "/api/v1/clicks/live"
}

export type ClickExportFormat = "csv" | "json"

/** At most this many clicks per export, newest first. */
export const CLICK_EXPORT_CAP = 50_000

export async function exportClicks(
  format: ClickExportFormat,
  filters: ClickFilters,
  range?: ClickRange | null
): Promise<{ blob: Blob; filename: string }> {
  const q = rangeParams(filterParams(filters, { format }), range)
  const res = await authedFetch(`/api/v1/clicks/export?${q}`, {
    method: "GET",
  })
  if (!res.ok) await parse(res)
  const disposition = res.headers.get("content-disposition") ?? ""
  const filename =
    /filename="?([^";]+)"?/.exec(disposition)?.[1] ?? `spoo-clicks.${format}`
  return { blob: await res.blob(), filename }
}

export type ClickBucket = { t: string; total: number; bots: number }

export type ClickHistogram = {
  interval_seconds: number
  from: string
  to: string
  /** Every bucket in the window, zeros included, oldest first. */
  buckets: ClickBucket[]
}

export function getClickHistogram(input: {
  range: { from: string; to?: string }
  filters: ClickFilters
  buckets?: number
}) {
  const q = rangeParams(
    filterParams(input.filters, { buckets: String(input.buckets ?? 60) }),
    input.range
  )
  return authedFetch(`/api/v1/clicks/histogram?${q}`, { method: "GET" }).then(
    (r) => parse<ClickHistogram>(r)
  )
}
