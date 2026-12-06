import posthog from "posthog-js"

import type { AuthUser } from "@/lib/api/auth"
import type { ShortenInput, UpdateUrlInput } from "@/lib/api/links"
import { POSTHOG_KEY } from "@/lib/flags"
import type { OnboardingPath, OnboardingStep } from "@/lib/onboarding"

/**
 * Product-analytics facade — the only module allowed to import posthog-js
 * (ESLint enforces this). Components call the typed emitters below; the
 * event names and property shapes live here and nowhere else, so the two
 * surfaces that share an action (dashboard + onboarding) can never drift.
 *
 * Without NEXT_PUBLIC_POSTHOG_KEY (mock mode, self-hosters, CI) every call
 * is a no-op — in dev the would-be event is console.debug'd instead, so
 * instrumentation is verifiable by eye against the mock backend.
 *
 * Properties are booleans, counts and enum strings only. Raw URLs,
 * passwords, tokens and emails never leave the app; keep it that way.
 */

const KEY = POSTHOG_KEY

let ready = false

/** Called once from instrumentation-client.ts, before hydration. */
export function initAnalytics() {
  if (ready || !KEY || typeof window === "undefined") return
  posthog.init(KEY, {
    // Same-origin reverse proxy (next.config.mjs) — first-party requests,
    // invisible to ad-block hostlists, EU data residency behind it.
    api_host: "/relay",
    ui_host: "https://eu.posthog.com",
    defaults: "2026-05-30",
    person_profiles: "identified_only",
    // Click/scroll/mouse-move heatmaps (viewed via the PostHog toolbar).
    // Coordinates + element metadata only — no screen content, and billed
    // as $0 (rides existing events). Session replay stays off.
    enable_heatmaps: true,
  })
  ready = true
}

function capture(event: string, props?: Record<string, unknown>) {
  if (!ready) {
    if (process.env.NODE_ENV === "development")
      console.debug(`[analytics] ${event}`, props ?? {})
    return
  }
  posthog.capture(event, props)
}

/* ---------- identity (wired in auth-context, nowhere else) ---------- */

/** Idempotent — safe to call on every session hydrate. No email: person
    properties stay PII-free by policy. */
export function identifyUser(user: AuthUser) {
  if (!ready) return
  posthog.identify(user.id, {
    email_verified: user.email_verified,
  })
}

/** Unlinks the device from the account so the next visitor starts clean.
    Call only on a real identified → signed-out transition; resetting an
    anonymous session would rotate its distinct id for nothing. */
export function resetUser() {
  if (!ready) return
  posthog.reset()
}

/* ---------- auth ---------- */

export function trackSignedUp(method: "password") {
  capture("user_signed_up", { method })
}

export function trackLoggedIn(method: "password") {
  capture("user_logged_in", { method })
}

/* ---------- links ---------- */

export function trackLinkCreated(
  input: ShortenInput,
  surface: "composer" | "onboarding" | "overview",
  opts?: { isCustomAlias?: boolean }
) {
  const geoCount = Object.keys(input.geo_rules ?? {}).length
  const variantCount = input.ab_variants?.length ?? 0
  capture("link_created", {
    surface,
    is_custom_alias: opts?.isCustomAlias ?? !!input.alias,
    has_custom_domain: !!input.domain,
    has_password: !!input.password,
    has_expiry: input.expire_after != null,
    has_max_clicks: input.max_clicks != null,
    has_expired_fallback: input.expired_redirect_url != null,
    has_geo_rules: geoCount > 0,
    geo_rules_count: geoCount,
    has_ab_variants: variantCount > 0,
    ab_variants_count: variantCount,
    has_meta_tags: !!input.meta_tags,
    has_tags: (input.tag_ids?.length ?? 0) > 0,
    tags_count: input.tag_ids?.length ?? 0,
    block_bots: !!input.block_bots,
    private_stats: !!input.private_stats,
  })
}

/** Which create-form options users deliberately touch, as it happens.
    Submit-time booleans (link_created) can't tell a considered default from
    an option nobody found, and the server only ever sees the final payload —
    this is the client-only signal. One event, option enum + set flag, so the
    whole option matrix is a single breakdown chart. */
export type CreateOption =
  | "alias"
  | "domain"
  | "password"
  | "expiry"
  | "starts_at"
  | "max_clicks"
  | "expired_redirect_url"
  | "block_bots"
  | "private_stats"
  | "geo_rules"
  | "ab_variants"
  | "meta_tags"
  | "tags"

export type CreateOptionSurface = "composer" | "hero" | "onboarding"

/** `set` is the option's new state: true when it now holds a value (or the
    switch is on), false when the user cleared it. Values never travel. */
export function trackCreateOptionToggled(
  option: CreateOption,
  set: boolean,
  surface: CreateOptionSurface
) {
  capture("create_option_toggled", { option, set, surface })
}

export function trackLinkUpdated(patch: UpdateUrlInput) {
  capture("link_updated", {
    changed_fields: Object.keys(patch).sort(),
    changed_count: Object.keys(patch).length,
  })
}

export function trackLinkDeleted() {
  capture("link_deleted")
}

export function trackLinksBulkAction(
  action: string,
  count: number,
  failed: number
) {
  capture("links_bulk_action", { action: action.toLowerCase(), count, failed })
}

/* ---------- API keys ---------- */

export function trackApiKeyCreated(
  input: { scopes: string[]; hasExpiry: boolean },
  surface: "developer" | "onboarding"
) {
  capture("api_key_created", {
    surface,
    scopes: [...input.scopes].sort(),
    scopes_count: input.scopes.length,
    has_admin_scope: input.scopes.some((s) => s.startsWith("admin")),
    has_expiry: input.hasExpiry,
  })
}

export function trackApiKeyDeleted(mode: "revoke" | "delete") {
  capture("api_key_deleted", { mode })
}

/* ---------- custom domains ---------- */

export function trackDomainAdded() {
  capture("domain_added")
}

export function trackDomainVerified(daysToVerify: number | null) {
  capture("domain_verified", {
    ...(daysToVerify != null ? { days_to_verify: daysToVerify } : {}),
  })
}

/* ---------- widget board ---------- */

export type WidgetAddSource = "gallery" | "custom" | "pin"

export function trackWidgetAdded(
  kind: string,
  page: string,
  source: WidgetAddSource,
  hasScope: boolean
) {
  capture("widget_added", {
    widget_kind: kind,
    page,
    source,
    has_scope: hasScope,
  })
}

export function trackWidgetRemoved(kind: string | null, page: string) {
  capture("widget_removed", { ...(kind ? { widget_kind: kind } : {}), page })
}

export function trackWidgetDuplicated(kind: string | null, page: string) {
  capture("widget_duplicated", { ...(kind ? { widget_kind: kind } : {}), page })
}

export function trackWidgetConfigUpdated(page: string, changed: string[]) {
  capture("widget_config_updated", { page, changed_fields: changed.sort() })
}

export function trackBoardGridChanged(page: string) {
  capture("board_grid_changed", { page })
}

export function trackBoardLayoutReset(page: string) {
  capture("board_layout_reset", { page })
}

export function trackBoardLayoutExported(page: string) {
  capture("board_layout_exported", { page })
}

export function trackBoardLayoutImported(page: string) {
  capture("board_layout_imported", { page })
}

/* ---------- anonymous hero funnel ---------- */

/** The landing's instant shortener: the top of the signup funnel. The
    activation metric downstream is "created a link and returned to look
    at it within 7 days" — these events are its raw material. */
export function trackLinkCreatedAnonymous(props: {
  usedOptions: boolean
  hasAlias: boolean
  hasPassword: boolean
  hasMaxClicks: boolean
}) {
  capture("link_created_anonymous", {
    used_options: props.usedOptions,
    is_custom_alias: props.hasAlias,
    has_password: props.hasPassword,
    has_max_clicks: props.hasMaxClicks,
  })
}

export function trackResultCardViewed() {
  capture("result_card_viewed")
}

/** The manage pitch on the result card — the #1 signup surface. */
export function trackManagePitchClicked() {
  capture("manage_pitch_clicked")
}

export function trackRecentLinkClicked(kind: "open" | "copy" | "stats") {
  capture("recent_links_clicked", { kind })
}

/* ---------- micro-features ---------- */

/** Small affordances worth knowing anyone ever uses (copy buttons, the
    palette, suggesters, undo…). One event with an enum property, so the
    whole discovery matrix is a single breakdown-by-action chart — and the
    union keeps the action list from sprawling into free-text. */
export type UiAction =
  | "copy_short_link"
  | "copy_api_key"
  | "copy_dns_record"
  | "copy_webhook_secret"
  | "command_menu_opened"
  | "command_executed"
  | "shortcuts_help_opened"
  | "stats_refreshed"
  | "alias_suggested"
  | "password_suggested"
  | "qr_downloaded"
  | "qr_customized"
  | "qr_copied"
  | "board_undo"
  | "board_redo"
  | "board_filter_applied"
  | "time_range_changed"
  | "links_searched"
  | "links_filtered"
  | "tag_saved"
  | "links_sorted"
  | "composer_opened"
  | "composer_tab_opened"
  | "shortener_options_opened"
  | "chart_expanded"
  | "app_explored"
  | "error_alias_claimed"
  // Public intake forms. detail: single|bulk for reports. Counts only —
  // reported codes, reasons and reporter emails never leave the app.
  | "report_submitted"
  | "contact_submitted"

/** `detail` is a low-cardinality qualifier (a preset token, a filter key,
    a command target) — never free text or user content. */
export function trackUiAction(action: UiAction, detail?: string) {
  capture("ui_action", { action, ...(detail ? { detail } : {}) })
}

/* ---------- free tools ---------- */

/** The tools are acquisition surfaces: the funnel that matters is
    pageview → used → shortened (became a spoo link) → signed up. One
    event, tool + action enums, so the whole matrix is one breakdown. */
export type ToolSlug =
  | "utm-builder"
  | "link-preview"
  | "url-expander"
  | "qr-code"

export type ToolAction = "used" | "copied" | "downloaded" | "shortened"

/** `detail` stays low-cardinality: an artifact kind or format, never
    user content. */
export function trackToolAction(
  tool: ToolSlug,
  action: ToolAction,
  detail?: string
) {
  capture("tool_action", { tool, action, ...(detail ? { detail } : {}) })
}

/* ---------- onboarding ---------- */

export function trackOnboardingStepCompleted(
  step: OnboardingStep,
  path?: OnboardingPath
) {
  capture("onboarding_step_completed", {
    step,
    ...(path ? { path } : {}),
  })
}

/** Skips are derivable: a completed funnel without a link_created /
    api_key_created event at surface=onboarding means the step was skipped. */
export function trackOnboardingCompleted(props: {
  heardFrom?: string
  artifactKind: "link" | "key" | null
}) {
  capture("onboarding_completed", {
    artifact_kind: props.artifactKind,
    ...(props.heardFrom ? { heard_from: props.heardFrom } : {}),
  })
}

/* ---------- plans ---------- */

/** Person property, not an event: the plan the dashboard resolved. */
export function trackPlanResolved(plan: string) {
  if (!ready) return
  posthog.setPersonProperties({ plan })
}

/** A status move seen by the client. Cancel and downgrade are the two the
    funnel cares about; every other move is a plan_changed. */
export function trackPlanChanged(
  before: { name: string | null; status: string | null },
  after: { name: string | null; status: string | null }
) {
  if (after.status === "cancel_at_period_end")
    capture("plan_cancelled", { ...after })
  else if (before.name === "pro" && after.name === "free")
    capture("plan_downgraded", { ...after })
  else
    capture("plan_changed", {
      from: before.name,
      to: after.name,
      status: after.status,
    })
  if (ready && after.name) posthog.setPersonProperties({ plan: after.name })
}

export function trackPricingViewed(surface: "pricing" | "upgrade") {
  capture("pricing_viewed", { surface })
}

/** No backend waitlist yet: the event is the list. */
export function trackWaitlistJoined(props: {
  plan: "business"
  email: string
  note: string
}) {
  capture("waitlist_joined", props)
}

export function trackPlanCtaClicked(plan: "pro", cadence: "monthly" | "year") {
  capture("plan_cta_clicked", { plan, cadence })
}

export function trackUpgradeStarted(
  cadence: "monthly" | "year",
  from?: string
) {
  capture("upgrade_started", { cadence, ...(from ? { from } : {}) })
}

export function trackUpgradeCompleted(props: {
  waited_ms: number
  from?: string
}) {
  capture("upgrade_completed", props)
}

export function trackLockedFeatureViewed(feature: string) {
  capture("locked_feature_viewed", { feature })
}

export function trackLockedFeatureUpgradeClicked(feature: string) {
  capture("locked_feature_upgrade_clicked", { feature })
}

export function trackProOnboarding(
  step: "started" | "completed" | "dismissed"
) {
  capture("pro_onboarding", { step })
}
