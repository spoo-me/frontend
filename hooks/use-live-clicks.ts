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
import { refreshSession } from "@/lib/api/client"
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
const MAX_CLOSED_RETRIES = 5

/** Merge live rows over history, newest first, one row per click_id. */
export function mergeClicks(live: ClickRow[], history: ClickRow[]): ClickRow[] {
  const seen = new Set<string>()
  const out: ClickRow[] = []
  for (const row of [...live, ...history]) {
    if (seen.has(row.click_id)) continue
    seen.add(row.click_id)
    out.push(row)
  }
  out.sort(
    (a, b) =>
      new Date(b.clicked_at).getTime() - new Date(a.clicked_at).getTime()
  )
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
  const isPaused = React.useEffectEvent(() => live.paused)

  React.useEffect(() => {
    if (!streamUrl) {
      setConn("off")
      setHistoryReady(true)
      return
    }
    setConn("connecting")
    let es: EventSource | null = null
    let retry: ReturnType<typeof setTimeout> | undefined
    let attempt = 0
    let openedOnce = false
    let closed = false
    const grace = setTimeout(() => setHistoryReady(true), HISTORY_GRACE_MS)

    const connect = () => {
      es = new EventSource(streamUrl)
      es.onopen = () => {
        const wasReconnect = openedOnce
        openedOnce = true
        attempt = 0
        setConn("open")
        setHistoryReady(true)
        if (wasReconnect && !isPaused()) void refetchHistory()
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
        es?.close()
        // Short-lived access tokens expire every 15m; refresh transparently
        // and reconnect before declaring the stream dead.
        if (reason === "unauthorized") {
          setConn("reconnecting")
          void refreshSession().then((ok) => {
            if (closed) return
            if (ok) {
              connect()
            } else {
              closed = true
              setConn("ended")
              ended(reason)
            }
          })
          return
        }
        closed = true
        setConn("ended")
        ended(reason)
      })
      es.onerror = () => {
        if (closed) return
        setHistoryReady(true)
        if (es?.readyState !== EventSource.CLOSED) {
          setConn("reconnecting")
          return
        }
        if (attempt >= MAX_CLOSED_RETRIES) {
          closed = true
          es?.close()
          setConn("ended")
          ended("unavailable")
          return
        }
        setConn("reconnecting")
        const delay = Math.min(30_000, 1_000 * 2 ** attempt++)
        retry = setTimeout(async () => {
          if (attempt === 1) await refreshSession()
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
