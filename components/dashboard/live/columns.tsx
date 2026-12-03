import type * as React from "react"
import {
  Bot,
  CircleHelp,
  Globe,
  Monitor,
  Smartphone,
  Tablet,
} from "lucide-react"

import type { ClickFilterKey, ClickRow } from "@/lib/api"
import { domainOf } from "@/lib/format"
import {
  countryName,
  DimensionIcon,
  Favicon,
} from "@/components/dashboard/dim-icon"

export type ColumnId =
  | "time"
  | "domain"
  | "short_code"
  | "destination"
  | "country"
  | "city"
  | "browser"
  | "os"
  | "device"
  | "referrer"
  | "bot"
  | "utm_source"
  | "utm_medium"
  | "utm_campaign"
  | "variant"
  | "trigger"
  | "redirect"
  | "click_id"

type Cell = {
  text: string
  icon?: React.ReactNode
}

export type LiveColumn = {
  id: ColumnId
  label: string
  width: number
  mono?: boolean
  align?: "right"
  cell: (row: ClickRow) => Cell | null
  /** The filter a cell adds; "" matches clicks where the field is unset. */
  filter?: { key: ClickFilterKey; value: (row: ClickRow) => string | null }
}

const unknown = (v: string | null | undefined) => !v || v === "Unknown"

const ICON = "size-4 shrink-0"
const GLYPH = "size-4 shrink-0 text-muted-foreground"

function dim(dimension: string, value: string) {
  return <DimensionIcon dimension={dimension} value={value} className={ICON} />
}

const DEVICE_ICON: Record<string, typeof Monitor> = {
  desktop: Monitor,
  mobile: Smartphone,
  tablet: Tablet,
}

function withIcon(cell: Cell, icon: React.ReactNode): Cell {
  return { ...cell, icon }
}

function plain(v: string | null | undefined, fallback = "unknown"): Cell {
  return unknown(v) ? { text: fallback } : { text: v as string }
}

function optional(v: string | null): Cell | null {
  return v ? { text: v } : null
}

const timeFmt = new Intl.DateTimeFormat(undefined, {
  month: "short",
  day: "numeric",
  hour: "2-digit",
  minute: "2-digit",
  second: "2-digit",
  hourCycle: "h23",
})

export function formatClickTime(iso: string) {
  return timeFmt.format(new Date(iso)).replace(",", "")
}

export const COLUMNS: LiveColumn[] = [
  {
    id: "time",
    label: "Time",
    width: 168,
    mono: true,
    cell: (r) => ({ text: formatClickTime(r.clicked_at) }),
  },
  {
    id: "domain",
    label: "Domain",
    width: 220,
    mono: true,
    cell: (r) => ({
      text: r.domain ?? "spoo.me",
      icon: <Favicon domain={r.domain ?? "spoo.me"} className={ICON} />,
    }),
    filter: { key: "domain", value: (r) => r.domain ?? "" },
  },
  {
    id: "short_code",
    label: "Short code",
    width: 150,
    mono: true,
    cell: (r) => ({ text: r.short_code }),
    filter: { key: "link", value: (r) => r.url_id },
  },
  {
    id: "destination",
    label: "Destination",
    width: 320,
    mono: true,
    cell: (r) =>
      r.destination
        ? {
            text: r.destination.replace(/^https?:\/\//, ""),
            icon: (
              <Favicon
                domain={domainOf(r.destination) || "spoo.me"}
                className={ICON}
              />
            ),
          }
        : null,
  },
  {
    id: "country",
    label: "Country",
    width: 200,
    cell: (r) =>
      unknown(r.country)
        ? {
            text: "unknown",
            icon: <Globe className={GLYPH} strokeWidth={1.75} />,
          }
        : {
            text: countryName(r.country),
            icon: (
              <DimensionIcon
                dimension="country"
                value={r.country}
                className="h-3.5 w-5 shrink-0 rounded-[2px]"
              />
            ),
          },
    filter: { key: "country", value: (r) => r.country },
  },
  {
    id: "city",
    label: "City",
    width: 180,
    cell: (r) =>
      withIcon(
        plain(r.city),
        unknown(r.country) ? (
          <Globe className={GLYPH} strokeWidth={1.75} />
        ) : (
          <DimensionIcon
            dimension="country"
            value={r.country}
            className="h-3.5 w-5 shrink-0 rounded-[2px]"
          />
        )
      ),
    filter: { key: "city", value: (r) => r.city },
  },
  {
    id: "browser",
    label: "Browser",
    width: 150,
    cell: (r) => withIcon(plain(r.browser), dim("browser", r.browser)),
    filter: { key: "browser", value: (r) => r.browser },
  },
  {
    id: "os",
    label: "OS",
    width: 150,
    cell: (r) => withIcon(plain(r.os), dim("os", r.os)),
    filter: { key: "os", value: (r) => r.os },
  },
  {
    id: "device",
    label: "Device",
    width: 140,
    cell: (r) => {
      const Icon = DEVICE_ICON[r.device ?? ""] ?? CircleHelp
      const icon = <Icon className={GLYPH} strokeWidth={1.75} />
      return unknown(r.device) || r.device === "unknown"
        ? { text: "unknown", icon }
        : {
            text:
              (r.device as string).charAt(0).toUpperCase() +
              (r.device as string).slice(1),
            icon,
          }
    },
    filter: { key: "device", value: (r) => r.device ?? "" },
  },
  {
    id: "referrer",
    label: "Referrer",
    width: 220,
    mono: true,
    cell: (r) =>
      withIcon(
        r.referrer ? { text: r.referrer } : { text: "direct" },
        dim("referrer", r.referrer ?? "direct")
      ),
    filter: { key: "referrer", value: (r) => r.referrer ?? "" },
  },
  {
    id: "bot",
    label: "Bot",
    width: 170,
    cell: (r) =>
      r.bot_name
        ? {
            text: r.bot_name,
            icon: <Bot className={GLYPH} strokeWidth={1.75} />,
          }
        : null,
    filter: { key: "bot", value: (r) => r.bot_name },
  },
  {
    id: "utm_source",
    label: "UTM source",
    width: 160,
    mono: true,
    cell: (r) => optional(r.utm_source),
    filter: { key: "utm_source", value: (r) => r.utm_source },
  },
  {
    id: "utm_medium",
    label: "UTM medium",
    width: 160,
    mono: true,
    cell: (r) => optional(r.utm_medium),
    filter: { key: "utm_medium", value: (r) => r.utm_medium },
  },
  {
    id: "utm_campaign",
    label: "UTM campaign",
    width: 180,
    mono: true,
    cell: (r) => optional(r.utm_campaign),
    filter: { key: "utm_campaign", value: (r) => r.utm_campaign },
  },
  {
    id: "variant",
    label: "Variant",
    width: 130,
    mono: true,
    cell: (r) =>
      r.variant_index === null
        ? { text: "default" }
        : { text: `variant ${r.variant_index + 1}` },
    filter: {
      key: "variant",
      value: (r) => (r.variant_index === null ? "" : String(r.variant_index)),
    },
  },
  {
    id: "trigger",
    label: "Via",
    width: 100,
    cell: (r) => ({ text: r.trigger === "qr" ? "QR scan" : "Link" }),
    filter: { key: "trigger", value: (r) => r.trigger ?? "link" },
  },
  {
    id: "redirect",
    label: "Redirect time",
    width: 120,
    mono: true,
    align: "right",
    cell: (r) =>
      r.redirect_ms === null ? null : { text: `${r.redirect_ms} ms` },
  },
  {
    id: "click_id",
    label: "Click ID",
    width: 320,
    mono: true,
    cell: (r) => ({ text: r.click_id }),
  },
]

export const DEFAULT_COLUMNS: ColumnId[] = [
  "time",
  "domain",
  "short_code",
  "destination",
  "country",
  "city",
  "browser",
  "os",
  "device",
  "referrer",
  "utm_source",
  "utm_medium",
  "utm_campaign",
]

/** How a filter reads in its chip: the column's label and the cell's text. */
export function describeFilter(row: ClickRow, column: LiveColumn) {
  return { label: column.label, value: column.cell(row)?.text ?? "none" }
}
