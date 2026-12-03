"use client"

import * as React from "react"
import { useInfiniteQuery } from "@tanstack/react-query"

import {
  type ClickFilters,
  type ClickRange,
  type ClickRow,
  getClicks,
  liveClicksUrl,
} from "@/lib/api"
import { useAuth } from "@/components/auth/auth-context"

export type LiveConnection =
  | "connecting"
  | "open"
  | "reconnecting"
  | "ended"
  /** A past window is selected: history only, no stream. */
  | "off"

const LIVE_CAP = 500
const PAGE = 50
/** History waits this long for the stream to open, so a dead stream never blocks the list. */
const HISTORY_GRACE_MS = 2_000

/** Merge live rows over history, newest first, one row per click_id. */
export function mergeClicks(live: ClickRow[], history: ClickRow[]): ClickRow[] {
  const seen = new Set<string>()
  const out: ClickRow[] = []
  for (const row of [...live, ...history]) {
    if (seen.has(row.click_id)) continue
    seen.add(row.click_id)
    out.push(row)
  }
  return out
}

type Live = { shown: ClickRow[]; held: ClickRow[]; paused: boolean }

/**
 * The live page's data: the SSE stream opens first so presence is set
 * before history is read, then history pages in under it. Mount it once per
 * filter set (key the caller): unmounting closes the stream, and mounting
 * again refetches history and resubscribes.
 */
export function useLiveClicks({
  filters,
  range,
  onEnded,
}: {
  filters: ClickFilters
  range: ClickRange | null
  onEnded: (reason: string) => void
}) {
  const { user } = useAuth()
  const [live, setLive] = React.useState<Live>({
    shown: [],
    held: [],
    paused: false,
  })
  const [arrivals, setArrivals] = React.useState<number[]>([])
  const [conn, setConn] = React.useState<LiveConnection>(
    range ? "off" : "connecting"
  )
  const [historyReady, setHistoryReady] = React.useState(range !== null)

  const history = useInfiniteQuery({
    queryKey: ["clicks", user?.id ?? null, filters, range],
    queryFn: ({ pageParam }) =>
      getClicks({ limit: PAGE, before: pageParam, filters, range }),
    initialPageParam: null as string | null,
    getNextPageParam: (last) => last.next_cursor ?? undefined,
    enabled: historyReady,
    staleTime: 0,
    refetchOnWindowFocus: false,
  })

  const streamUrl = range ? null : liveClicksUrl(filters)
  const ended = React.useEffectEvent((reason: string) => onEnded(reason))
  const refetchHistory = React.useEffectEvent(() => history.refetch())

  React.useEffect(() => {
    if (!streamUrl) return
    let es: EventSource | null = null
    let retry: ReturnType<typeof setTimeout> | undefined
    let attempt = 0
    let closed = false
    const grace = setTimeout(() => setHistoryReady(true), HISTORY_GRACE_MS)

    const connect = () => {
      es = new EventSource(streamUrl)
      es.onopen = () => {
        attempt = 0
        setConn("open")
        setHistoryReady(true)
      }
      es.addEventListener("click", (e) => {
        let row: ClickRow
        try {
          row = JSON.parse((e as MessageEvent<string>).data) as ClickRow
        } catch {
          return
        }
        const now = Date.now()
        setArrivals((a) => [...a.filter((t) => now - t < 60_000), now])
        setLive((l) =>
          l.paused
            ? { ...l, held: [row, ...l.held].slice(0, LIVE_CAP) }
            : { ...l, shown: [row, ...l.shown].slice(0, LIVE_CAP) }
        )
      })
      es.addEventListener("end", (e) => {
        let reason = "ended"
        try {
          reason =
            (
              JSON.parse((e as MessageEvent<string>).data) as {
                reason?: string
              }
            ).reason ?? reason
        } catch {}
        closed = true
        es?.close()
        setConn("ended")
        ended(reason)
      })
      es.onerror = () => {
        if (closed) return
        setHistoryReady(true)
        setConn("reconnecting")
        if (es?.readyState !== EventSource.CLOSED) return
        // A closed stream was refused (expired token, 403, 429): the history
        // refetch refreshes the session, then the stream retries.
        const delay = Math.min(30_000, 1_000 * 2 ** attempt++)
        retry = setTimeout(async () => {
          await refetchHistory()
          if (!closed) connect()
        }, delay)
      }
    }
    connect()

    return () => {
      closed = true
      clearTimeout(grace)
      clearTimeout(retry)
      es?.close()
    }
  }, [streamUrl])

  const setPaused = React.useCallback((paused: boolean) => {
    setLive((l) =>
      paused
        ? { ...l, paused: true }
        : {
            paused: false,
            held: [],
            shown: [...l.held, ...l.shown].slice(0, LIVE_CAP),
          }
    )
  }, [])

  const historyRows = React.useMemo(
    () => history.data?.pages.flatMap((p) => p.clicks) ?? [],
    [history.data]
  )
  const rows = React.useMemo(
    () => mergeClicks(live.shown, historyRows),
    [live.shown, historyRows]
  )
  const liveIds = React.useMemo(
    () => new Set(live.shown.map((r) => r.click_id)),
    [live.shown]
  )

  return {
    rows,
    liveIds,
    held: live.held.length,
    paused: live.paused,
    setPaused,
    arrivals,
    conn,
    history,
  }
}
