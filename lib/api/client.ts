/**
 * Transport layer for the spoo.me FastAPI backend, reached through the
 * same-origin proxy in next.config.mjs (/auth, /oauth, /api/v1 → SPOO_API_URL).
 *
 * Auth is cookie-borne (HttpOnly access + refresh JWT pair) — every call is
 * same-origin so cookies ride along automatically. On a 401 we run ONE
 * shared POST /auth/refresh (single-flight: concurrent 401s await the same
 * promise — the backend rotates refresh tokens, so parallel refreshes would
 * invalidate each other) and retry the original request once.
 */

/** Structured error body every backend endpoint returns. */
type ErrorBody = {
  error?: string
  code?: string
  field?: string
  details?: { missing_requirements?: string[] } & Record<string, unknown>
}

export class SpooApiError extends Error {
  status: number
  code: string
  field?: string
  details?: ErrorBody["details"]

  constructor(status: number, body: ErrorBody | null) {
    super(body?.error ?? `Request failed (${status})`)
    this.name = "SpooApiError"
    this.status = status
    // /auth/refresh returns UPPERCASE codes, everything else lowercase —
    // normalize so callers can match one literal.
    this.code = (body?.code ?? "unknown_error").toLowerCase()
    this.field = body?.field
    this.details = body?.details
  }

  get isRateLimit() {
    return this.status === 429
  }
  get needsVerification() {
    return this.code === "email_not_verified"
  }
}

export async function parse<T>(res: Response): Promise<T> {
  if (res.ok) return (await res.json()) as T
  const body = (await res.json().catch(() => null)) as ErrorBody | null
  throw new SpooApiError(res.status, body)
}

export function jsonInit(method: string, body?: unknown): RequestInit {
  return {
    method,
    headers: body !== undefined ? { "Content-Type": "application/json" } : {},
    body: body !== undefined ? JSON.stringify(body) : undefined,
  }
}

/**
 * Which app surface this request originates from, for the X-Spoo-Client
 * attribution header. Browser-side it's inferred from the current route:
 * /dashboard and /onboarding are the signed-in app, everything else is the
 * public landing surface. Server-side callers are the public pages
 * (/stats/{code}, /{code}+), so no window means "landing".
 */
function clientTag(): "dashboard" | "landing" {
  if (typeof window === "undefined") return "landing"
  const path = window.location.pathname
  return /^\/(dashboard|onboarding)(\/|$)/.test(path) ? "dashboard" : "landing"
}

/**
 * fetch with the X-Spoo-Client attribution header stamped on. Every call to
 * the spoo.me backend goes through here (directly or via authedFetch) —
 * never use it for third-party hosts, the header is ours alone.
 */
export function apiFetch(
  path: string,
  init: RequestInit = {}
): Promise<Response> {
  const headers = new Headers(init.headers)
  headers.set("X-Spoo-Client", clientTag())
  return fetch(path, { ...init, headers })
}

/**
 * Every authenticated backend response carries X-Entitlements-Version.
 * Subscribers (the entitlements query) compare it with the version they
 * hold and refetch when it moved, so an override, a lapse or a payment lands
 * on the next request without a push channel.
 */
type VersionListener = (version: number) => void
const versionListeners = new Set<VersionListener>()

export function onEntitlementsVersion(listener: VersionListener): () => void {
  versionListeners.add(listener)
  return () => {
    versionListeners.delete(listener)
  }
}

export function noteEntitlementsVersion(res: Response): void {
  const raw = res.headers.get("X-Entitlements-Version")
  if (raw === null) return
  const version = Number(raw)
  if (!Number.isInteger(version)) return
  for (const listener of versionListeners) listener(version)
}

/** Single-flight refresh: all concurrent 401 handlers share one attempt. */
let refreshInFlight: Promise<boolean> | null = null

export function refreshSession(): Promise<boolean> {
  refreshInFlight ??= apiFetch("/auth/refresh", { method: "POST" })
    .then((r) => r.ok)
    .catch(() => false)
    .finally(() => {
      refreshInFlight = null
    })
  return refreshInFlight
}

/** Fetch that transparently refreshes the access token once on 401 — and
    once on a stale email_verified claim (verification can land out of band:
    another tab, support, an admin flip; the refreshed token re-reads the
    database). */
export async function authedFetch(
  path: string,
  init: RequestInit
): Promise<Response> {
  const res = await apiFetch(path, init)
  const claimStale =
    res.status === 403 &&
    (await res
      .clone()
      .json()
      .then(
        (b: { code?: string }) =>
          // The wire code is uppercase on this path; SpooApiError's
          // lowercase normalization doesn't run on a raw body read.
          String(b?.code ?? "").toLowerCase() === "email_not_verified"
      )
      .catch(() => false))
  if (res.status !== 401 && !claimStale) {
    noteEntitlementsVersion(res)
    return res
  }
  const refreshed = await refreshSession()
  if (!refreshed) return res
  const retried = await apiFetch(path, init)
  noteEntitlementsVersion(retried)
  return retried
}
