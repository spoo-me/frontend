import type { ClickRow } from "@/lib/api"

import type { MockLink } from "./seed"

const PLACES: Array<[string, string]> = [
  ["US", "San Francisco"],
  ["IN", "Bengaluru"],
  ["DE", "Berlin"],
  ["GB", "London"],
  ["BR", "São Paulo"],
  ["JP", "Tokyo"],
  ["CA", "Toronto"],
  ["FR", "Paris"],
  ["US", "New York"],
  ["NL", "Amsterdam"],
]
const VISITORS: Array<[string, string, string]> = [
  ["Chrome", "Mac OS X", "desktop"],
  ["Safari", "iOS", "mobile"],
  ["Chrome", "Android", "mobile"],
  ["Firefox", "Linux", "desktop"],
  ["Edge", "Windows", "desktop"],
  ["Chrome", "Windows", "desktop"],
]
const REFERRERS = [
  null,
  "x.com",
  "news.ycombinator.com",
  "google.com",
  "github.com",
  "reddit.com",
  "linkedin.com",
  null,
]
const UTMS: Array<[string | null, string | null, string | null]> = [
  [null, null, null],
  ["newsletter", "email", "launch"],
  ["x", "social", null],
  [null, null, null],
  ["hn", null, "launch"],
]

function rand(seed: number) {
  const x = Math.sin(seed * 9301 + 49297) * 233280
  return x - Math.floor(x)
}

function pick<T>(list: T[], seed: number): T {
  return list[Math.floor(rand(seed) * list.length)]
}

function click(
  links: MockLink[],
  seed: number,
  at: Date,
  id: string
): ClickRow {
  const link = pick(links, seed)
  const [country, city] = pick(PLACES, seed + 1)
  const [browser, os, device] = pick(VISITORS, seed + 2)
  const [utm_source, utm_medium, utm_campaign] = pick(UTMS, seed + 4)
  const bot = rand(seed + 5) < 0.06
  return {
    click_id: id,
    clicked_at: at.toISOString(),
    short_code: link.alias,
    url_id: link.id,
    domain: link.domain,
    country,
    city,
    browser: bot ? "Other" : browser,
    os: bot ? "Other" : os,
    device: bot ? "unknown" : device,
    referrer: pick(REFERRERS, seed + 3),
    bot_name: bot ? "Slackbot" : null,
    utm_source,
    utm_medium,
    utm_campaign,
    variant_index: null,
    redirect_ms: 3 + Math.floor(rand(seed + 6) * 40),
    destination: link.long_url ?? null,
  }
}

const HISTORY = 240
/** A fixed anchor so paging is stable across requests within a session. */
const ANCHOR = Date.now()

export function mockClickHistory(
  links: MockLink[],
  params: URLSearchParams
): { clicks: ClickRow[]; next_cursor: string | null } {
  if (!links.length) return { clicks: [], next_cursor: null }
  const limit = Math.min(100, Math.max(1, Number(params.get("limit") ?? 50)))
  const link = params.get("link")
  const all: ClickRow[] = []
  let t = ANCHOR
  for (let i = 0; i < HISTORY; i++) {
    t -= Math.floor(20_000 + rand(i + 7) * 900_000)
    all.push(click(links, i, new Date(t), `mock-h-${i}`))
  }
  const rows = link ? all.filter((r) => r.url_id === link) : all
  const start = Number(params.get("before") ?? 0)
  const page = rows.slice(start, start + limit)
  return {
    clicks: page,
    next_cursor: start + limit < rows.length ? String(start + limit) : null,
  }
}

/** SSE: a click every one to four seconds, a ping every fifteen. */
export function mockLiveStream(
  links: MockLink[],
  link: string | null,
  signal: AbortSignal
): Response {
  const enc = new TextEncoder()
  let n = 0
  const pool = link ? links.filter((l) => l.id === link) : links
  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      const timers: ReturnType<typeof setTimeout>[] = []
      const send = (s: string) => {
        try {
          controller.enqueue(enc.encode(s))
        } catch {}
      }
      send(": connected\n\n")
      const next = () => {
        const delay = 1_000 + Math.floor(Math.random() * 3_000)
        timers.push(
          setTimeout(() => {
            if (pool.length) {
              const row = click(
                pool,
                Date.now() % 100_000,
                new Date(),
                `mock-l-${Date.now()}-${n++}`
              )
              send(
                `id: ${Date.now()}-0\nevent: click\ndata: ${JSON.stringify(row)}\n\n`
              )
            }
            next()
          }, delay)
        )
      }
      next()
      const ping = setInterval(() => send(": ping\n\n"), 15_000)
      signal.addEventListener("abort", () => {
        timers.forEach(clearTimeout)
        clearInterval(ping)
        try {
          controller.close()
        } catch {}
      })
    },
  })
  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-cache",
      "X-Accel-Buffering": "no",
    },
  })
}
