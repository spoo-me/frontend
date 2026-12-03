"use client"

import * as React from "react"

import type { UrlListItem } from "@/lib/api"
import { formatCount, formatWhen } from "@/lib/format"
import { StatusPill } from "@/components/dashboard/status-pill"
import { ScheduledState } from "@/components/dashboard/links/scheduled-state"
import { TagList } from "@/components/dashboard/tags/tag-picker"

export type LinkSort = "created_at" | "last_click" | "total_clicks" | "qr_scans"

export type LinkColumnId =
  | "tags"
  | "status"
  | "clicks"
  | "qr_scans"
  | "last_click"
  | "created"
  | "expires"

export type LinkColumn = {
  id: LinkColumnId
  label: string
  sort?: LinkSort
  align?: "center" | "right"
  /** Breakpoint hiding, so the default set still fits a phone. */
  hide?: string
  cell: (
    link: UrlListItem,
    ctx: { onTagClick: (id: string) => void }
  ) => React.ReactNode
}

const MUTED = "text-[13px] text-muted-foreground"
const COUNT = "font-medium font-mono text-foreground text-sm tabular-nums"

const dateOf = (unix: number) =>
  new Date(unix * 1000).toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
    year: "numeric",
  })

export const LINK_COLUMNS: LinkColumn[] = [
  {
    id: "tags",
    label: "Tags",
    align: "center",
    hide: "lg:table-cell",
    cell: (l, { onTagClick }) => (
      <TagList tags={l.tags ?? []} limit={2} onTagClick={onTagClick} />
    ),
  },
  {
    id: "status",
    label: "Status",
    align: "center",
    hide: "sm:table-cell",
    cell: (l) =>
      l.status === "SCHEDULED" && l.starts_at != null ? (
        <ScheduledState startsAt={l.starts_at} />
      ) : (
        <StatusPill status={l.status} />
      ),
  },
  {
    id: "clicks",
    label: "Clicks",
    sort: "total_clicks",
    align: "right",
    cell: (l) => <span className={COUNT}>{formatCount(l.total_clicks)}</span>,
  },
  {
    id: "qr_scans",
    label: "QR scans",
    sort: "qr_scans",
    align: "right",
    cell: (l) => <span className={COUNT}>{formatCount(l.qr_scans ?? 0)}</span>,
  },
  {
    id: "last_click",
    label: "Last click",
    sort: "last_click",
    hide: "md:table-cell",
    cell: (l) => <span className={MUTED}>{formatWhen(l.last_click)}</span>,
  },
  {
    id: "created",
    label: "Created",
    sort: "created_at",
    hide: "lg:table-cell",
    cell: (l) => <span className={MUTED}>{formatWhen(l.created_at)}</span>,
  },
  {
    id: "expires",
    label: "Expires",
    cell: (l) => (
      <span className={MUTED}>
        {l.expire_after == null ? "never" : dateOf(l.expire_after)}
      </span>
    ),
  },
]

export const DEFAULT_LINK_COLUMNS: LinkColumnId[] = [
  "tags",
  "status",
  "clicks",
  "last_click",
  "created",
]

const KEY = "spoo:links:columns"

function saved(): LinkColumnId[] {
  if (typeof window === "undefined") return DEFAULT_LINK_COLUMNS
  try {
    const v: unknown = JSON.parse(localStorage.getItem(KEY) ?? "null")
    return Array.isArray(v)
      ? LINK_COLUMNS.map((c) => c.id).filter((id) => v.includes(id))
      : DEFAULT_LINK_COLUMNS
  } catch {
    return DEFAULT_LINK_COLUMNS
  }
}

/** The chosen columns, kept per browser like the live feed's. */
export function useLinkColumns() {
  const [ids, setIds] = React.useState<LinkColumnId[]>(DEFAULT_LINK_COLUMNS)
  // Loaded after mount: the server render must match a storage-less client.
  React.useEffect(() => setIds(saved()), [])
  const update = (next: LinkColumnId[]) => {
    setIds(next)
    localStorage.setItem(KEY, JSON.stringify(next))
  }
  return {
    ids,
    toggle: (id: LinkColumnId, on: boolean) =>
      update(on ? [...ids, id] : ids.filter((x) => x !== id)),
    reset: () => update(DEFAULT_LINK_COLUMNS),
  }
}
