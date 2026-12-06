"use client"

import * as React from "react"
import { usePathname, useRouter } from "next/navigation"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import {
  CalendarClock,
  Check,
  ChevronDown,
  CircleAlert,
  CornerDownLeft,
  Crown,
  Dices,
  Globe,
  KeyRound,
  LoaderCircle,
  Lock,
  Pencil,
  Plus,
  QrCode,
  RotateCcw,
  Shield,
  Shuffle,
  X,
} from "lucide-react"
import {
  FaDiscord,
  FaLinkedinIn,
  FaSlack,
  FaWhatsapp,
  FaXTwitter,
} from "react-icons/fa6"
import { toast } from "sonner"

import { trackLinkCreated, trackUiAction } from "@/lib/analytics"
import {
  fetchUrlMetadata,
  listCustomDomains,
  shorten,
  SpooApiError,
  type CustomDomain,
  type ShortenInput,
  type ShortUrl,
} from "@/lib/api"
import { CLICK_CAP_PROBLEM, CLICK_CAP_RE, urlProblem } from "@/lib/validation"
import { countGraphemes, suggestEmojiAlias } from "@/lib/emoji-alias"
import { emojiPolicyHint, useAliasCheck } from "@/hooks/use-alias-check"
import { useCreateOptionTracker } from "@/hooks/use-create-option-tracker"
import { useAcceptedEmoji, useGenerateEmoji } from "@/hooks/use-emoji-set"
import { useFeature } from "@/hooks/use-features"
import { useProGate } from "@/hooks/use-pro-gate"
import { stashDraft, takeComposerDraft } from "@/lib/entitlements/draft-stash"
import { cn } from "@/lib/utils"
import { QR_BG_COLOR, styleFromDesign } from "@/lib/qr/design"
import { qrScanProblem } from "@/lib/qr/contrast"
import type { QrDesign } from "@/lib/qr/types"
import { Velvet } from "@/components/shared/velvet"
import {
  type MetaPlatform,
  MetaPreview,
} from "@/components/shared/meta-preview"
import {
  isDefaultQrDesign,
  QrEditor,
  QrModal,
  QrPreview,
  useQrBase,
  useTrackedEdit,
} from "@/components/shared/qr-modal"
import { FeatureMark, ProMark, PRO_BUTTON } from "@/components/plan/pro-mark"
import { UpsellDialog } from "@/components/plan/upsell-dialog"
import { DateTimeField } from "@/components/dashboard/date-time-field"
import { InfoHint } from "@/components/dashboard/info-hint"
import { Kbd } from "@/components/dashboard/kbd"
import { PasswordInput } from "@/components/dashboard/password-input"
import { Segmented } from "@/components/dashboard/segmented"
import { notifyLinkCreated } from "@/components/dashboard/links/create-toast"
import { EmojiPicker } from "@/components/dashboard/links/emoji-picker"
import {
  completeGeoRules,
  completeVariants,
  emptyMetaDraft,
  geoRulesProblem,
  GeoRulesEditor,
  looksLikeUrl,
  metaFetchNotice,
  MetaTagsEditor,
  metaTagsOf,
  metaTagsProblem,
  normalizeUrl,
  prefillDraftOf,
  prefillHasData,
  VariantsEditor,
  variantsProblem,
  variantTotal,
  type GeoRuleDraft,
  type MetaDraft,
  type VariantDraft,
} from "@/components/dashboard/links/link-feature-editors"
import { UrlInput } from "@/components/dashboard/links/url-input"
import { TagPicker } from "@/components/dashboard/tags/tag-picker"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip"

const OPEN_EVENT = "spoo:new-link"
const STATE_EVENT = "spoo:composer-open"

/** Subscribe to the composer opening and closing; returns the unsubscribe. */
export function onLinkComposerOpen(cb: (open: boolean) => void) {
  const handler = (e: Event) => cb((e as CustomEvent<boolean>).detail)
  window.addEventListener(STATE_EVENT, handler)
  return () => window.removeEventListener(STATE_EVENT, handler)
}

/** Every field of the form, minus the password, so a draft can be parked
    while the user goes to pay and put back exactly. */
export type ComposerDraft = {
  tab: string
  longUrl: string
  alias: string
  domain: string
  expiry: string
  startsAt: string
  preStartUrl: string
  maxClicks: string
  fallbackUrl: string
  geoRules: GeoRuleDraft[]
  variants: VariantDraft[]
  meta: MetaDraft
  metaCustomized: boolean
  blockBots: boolean
  privateStats: boolean
  tagIds: string[]
  qrDesign?: QrDesign | null
}

type ComposerPreset = {
  domain?: string
  longUrl?: string
  tab?: string
  draft?: ComposerDraft
}

type SubDialogKind = "schedule" | "password" | "geo" | "ab" | "qr" | "meta"

function subDialogFromTab(tab?: string): SubDialogKind | null {
  switch (tab) {
    case "lifetime":
    case "schedule":
      return "schedule"
    case "security":
    case "password":
      return "password"
    case "targeting":
    case "geo":
      return "geo"
    case "ab":
      return "ab"
    case "metadata":
    case "meta":
      return "meta"
    case "qr":
      return "qr"
    default:
      return null
  }
}

type QueuedComposerPreset = {
  preset: ComposerPreset
  targetPath: string
  expiresAt: number
}

const QUEUED_PRESET_TTL_MS = 15_000
let queuedPreset: QueuedComposerPreset | null = null

export function openLinkComposer(opts?: ComposerPreset) {
  window.dispatchEvent(new CustomEvent(OPEN_EVENT, { detail: opts }))
}

/**
 * Queue the composer to open on the next matching `/dashboard*` mount or route
 * change (used when navigating out of `/upgrade/*`, which has its own layout
 * shell). Scoped to `targetPath` and expires after 15 seconds if unused.
 */
export function queueLinkComposer(
  opts?: ComposerPreset,
  targetPath = "/dashboard/links"
) {
  queuedPreset = {
    preset: opts ?? {},
    targetPath,
    expiresAt: Date.now() + QUEUED_PRESET_TTL_MS,
  }
}

/** Suggesters: memorable words, no lookalike characters. */
const WORDS =
  "amber anchor basil beacon birch bishop bramble bronze cedar cinder cobalt comet copper coral cypress delta dune ember fable falcon fennel fjord garnet gossamer granite harbor hazel heron indigo ivory juniper kelp koala lantern larch lichen lumen maple marble meadow nectar nimbus onyx opal orchid otter pebble pewter pixel quartz quill raven reef rowan sable saffron slate sorrel spruce thistle topaz tundra umber velvet willow zephyr zinc".split(
    " "
  )
/** Unbiased crypto-random integer in [0, bound). */
const randInt = (bound: number) => {
  const buf = new Uint32Array(1)
  const limit = Math.floor(4294967296 / bound) * bound
  do {
    crypto.getRandomValues(buf)
  } while (buf[0] >= limit)
  return buf[0] % bound
}
const pickWord = () => WORDS[randInt(WORDS.length)]
// "." separators: backend URL-password rule requires a letter, a digit and
// an "@" or "." with no two consecutive specials (shared/validators.py).
// Three words and three digits from a 64-word list: about 28 bits, where
// two words and two digits was under 16, small enough to walk online.
const suggestPassword = () =>
  `${pickWord()}.${pickWord()}.${pickWord()}.${100 + randInt(900)}`
const SHORT_CODE_ALPHABET =
  "23456789abcdefghjkmnpqrstuvwxyzABCDEFGHJKMNPQRSTUVWXYZ"
// Backend v2 uses 7-char codes; 6-char codes fall back to legacy v1-first lookup.
const suggestRandomCode = (len = 7) => {
  let out = ""
  for (let i = 0; i < len; i++) {
    out += SHORT_CODE_ALPHABET[randInt(SHORT_CODE_ALPHABET.length)]
  }
  return out
}
const suggestAlias = () => `${pickWord()}-${10 + randInt(89)}`

const SOCIAL_PLATFORMS = [
  { value: "x" as const, icon: FaXTwitter, ariaLabel: "X" },
  { value: "whatsapp" as const, icon: FaWhatsapp, ariaLabel: "WhatsApp" },
  { value: "discord" as const, icon: FaDiscord, ariaLabel: "Discord" },
  { value: "slack" as const, icon: FaSlack, ariaLabel: "Slack" },
  { value: "linkedin" as const, icon: FaLinkedinIn, ariaLabel: "LinkedIn" },
]

function Field({
  label,
  info,
  hint,
  error,
  badge,
  children,
}: {
  label: string
  info?: React.ReactNode
  hint?: string
  error?: string | null
  badge?: React.ReactNode
  children: React.ReactNode
}) {
  return (
    <div className="space-y-1.5">
      <span className="flex min-h-5 items-center gap-1.5">
        <Label className="font-medium text-foreground text-sm">{label}</Label>
        {info}
        {badge}
      </span>
      {children}
      {error ? (
        <p className="text-[13px] text-destructive">{error}</p>
      ) : (
        hint && <p className="text-[13px] text-muted-foreground/75">{hint}</p>
      )}
    </div>
  )
}

function ClearableDate({
  value,
  onChange,
  placeholder,
  defaultTime,
  minDate,
  maxDate,
  clearLabel,
}: {
  value: string
  onChange: (v: string) => void
  placeholder: string
  defaultTime?: string
  minDate?: Date
  maxDate?: Date
  clearLabel: string
}) {
  return (
    <div className="relative">
      <DateTimeField
        value={value}
        onChange={onChange}
        placeholder={placeholder}
        defaultTime={defaultTime}
        minDate={minDate}
        maxDate={maxDate}
        className={cn("w-full", value && "pr-8")}
      />
      {value && (
        <button
          type="button"
          onClick={() => onChange("")}
          aria-label={clearLabel}
          className="absolute top-1/2 right-2 flex size-6 -translate-y-1/2 cursor-pointer items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
        >
          <X className="size-3.5" />
        </button>
      )}
    </div>
  )
}

/* ----------------------------------------------------------- sub-dialogs */

type ScheduleValues = {
  startsAt: string
  preStartUrl: string
  expiry: string
  maxClicks: string
  fallbackUrl: string
}

function ScheduleSubDialog({
  open,
  onOpenChange,
  initial,
  showScheduling,
  showFallback,
  serverFallbackError,
  onSave,
}: {
  open: boolean
  onOpenChange: (v: boolean) => void
  initial: ScheduleValues
  showScheduling: boolean
  showFallback: boolean
  serverFallbackError: { url: string; message: string } | null
  onSave: (next: ScheduleValues) => void
}) {
  const [draft, setDraft] = React.useState<ScheduleValues>(initial)
  React.useEffect(() => {
    if (open) setDraft(initial)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open])

  const patch = (p: Partial<ScheduleValues>) =>
    setDraft((prev) => ({ ...prev, ...p }))

  const startDate = draft.startsAt ? new Date(draft.startsAt) : null
  const expiryDate = draft.expiry ? new Date(draft.expiry) : null
  const startPassed =
    startDate && startDate.getTime() <= Date.now()
      ? "The go-live time has already passed."
      : null
  const orderProblem =
    startDate && expiryDate && expiryDate <= startDate
      ? "Expiration must be after the go-live time."
      : null
  const preStartProblem =
    draft.startsAt && draft.preStartUrl.trim()
      ? urlProblem(draft.preStartUrl)
      : null
  const capSet = CLICK_CAP_RE.test(draft.maxClicks.trim())
  const maxClicksProblem =
    draft.maxClicks.trim() !== "" && !capSet ? CLICK_CAP_PROBLEM : null
  const fallbackActive =
    (draft.expiry !== "" || capSet) && draft.fallbackUrl.trim() !== ""
  const fallbackProblem = fallbackActive
    ? (urlProblem(draft.fallbackUrl) ??
      (serverFallbackError?.url === normalizeUrl(draft.fallbackUrl)
        ? serverFallbackError.message
        : null))
    : null

  const hasProblem = Boolean(
    startPassed ||
      orderProblem ||
      preStartProblem ||
      maxClicksProblem ||
      fallbackProblem
  )
  const hasAny = Boolean(
    draft.startsAt ||
      draft.preStartUrl ||
      draft.expiry ||
      draft.maxClicks ||
      draft.fallbackUrl
  )

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="gap-5 p-6 sm:max-w-[560px]">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-1.5">
            Schedule &amp; limits
            <InfoHint label="About schedule and limits">
              Times use your local timezone and apply automatically at redirect
              time.
            </InfoHint>
          </DialogTitle>
          <DialogDescription>
            Control when this link goes live, expires, or reaches a click cap.
          </DialogDescription>
        </DialogHeader>

        <div className="-m-1 max-h-[70vh] space-y-4 overflow-y-auto p-1">
          {showScheduling && (
            <Velvet feature="link_scheduling">
              <div className="space-y-4">
                <Field
                  label="Starts"
                  info={
                    <InfoHint label="About start time">
                      Keep this link inactive until the scheduled date and time.
                    </InfoHint>
                  }
                  badge={<FeatureMark feature="link_scheduling" />}
                  error={startPassed}
                >
                  <ClearableDate
                    value={draft.startsAt}
                    onChange={(v) => patch({ startsAt: v })}
                    placeholder="Now"
                    defaultTime="09:00"
                    maxDate={expiryDate ?? undefined}
                    clearLabel="Clear start time"
                  />
                </Field>
                {draft.startsAt && (
                  <Field
                    label="Before it starts"
                    info={
                      <InfoHint label="About pre-start redirect">
                        Optional URL to redirect visitors who open this link
                        before it goes live.
                      </InfoHint>
                    }
                    error={preStartProblem}
                    hint="Blank shows a waiting page."
                  >
                    <UrlInput
                      value={draft.preStartUrl}
                      onChange={(e) => patch({ preStartUrl: e.target.value })}
                      placeholder="https://example.com/coming-soon"
                    />
                  </Field>
                )}
              </div>
            </Velvet>
          )}

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Field
              label="Expires"
              info={
                <InfoHint label="About expiration">
                  Stop redirecting to the destination after this date and time.
                </InfoHint>
              }
              error={orderProblem}
            >
              <ClearableDate
                value={draft.expiry}
                onChange={(v) => patch({ expiry: v })}
                placeholder="Never"
                minDate={startDate ?? undefined}
                clearLabel="Clear expiration"
              />
            </Field>
            <Field
              label="Max clicks"
              info={
                <InfoHint label="About click limit">
                  Automatically expire this link once it reaches this total
                  click count.
                </InfoHint>
              }
              error={maxClicksProblem}
            >
              <Input
                type="number"
                min={1}
                step={1}
                value={draft.maxClicks}
                onChange={(e) => patch({ maxClicks: e.target.value })}
                placeholder="Unlimited"
                className="font-mono text-xs"
              />
            </Field>
          </div>

          {showFallback && (draft.expiry !== "" || capSet) && (
            <Velvet feature="expired_fallback">
              <Field
                label="After it ends"
                info={
                  <InfoHint label="About expired redirect">
                    Optional URL to send visitors to once the link expires or
                    hits its click cap.
                  </InfoHint>
                }
                badge={<FeatureMark feature="expired_fallback" />}
                error={fallbackProblem}
                hint="Blank shows an ended page."
              >
                <UrlInput
                  value={draft.fallbackUrl}
                  onChange={(e) => patch({ fallbackUrl: e.target.value })}
                  placeholder="https://example.com/ended"
                />
              </Field>
            </Velvet>
          )}
        </div>

        <div className="flex items-center justify-between gap-2 pt-1">
          <div>
            {hasAny && (
              <Button
                type="button"
                variant="ghost"
                onClick={() =>
                  setDraft({
                    startsAt: "",
                    preStartUrl: "",
                    expiry: "",
                    maxClicks: "",
                    fallbackUrl: "",
                  })
                }
              >
                Clear
              </Button>
            )}
          </div>
          <Button
            type="button"
            disabled={hasProblem}
            onClick={() => {
              onSave(draft)
              onOpenChange(false)
            }}
          >
            Apply
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  )
}

function PasswordSubDialog({
  open,
  onOpenChange,
  initial,
  initialVisible,
  onSave,
}: {
  open: boolean
  onOpenChange: (v: boolean) => void
  initial: string
  initialVisible: boolean
  onSave: (password: string, visible: boolean) => void
}) {
  const [draft, setDraft] = React.useState(initial)
  const [visible, setVisible] = React.useState(initialVisible)
  React.useEffect(() => {
    if (open) {
      setDraft(initial)
      setVisible(initialVisible)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open])

  const commit = () => {
    onSave(draft, visible)
    onOpenChange(false)
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="gap-5 p-6 sm:max-w-[460px]">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-1.5">
            Password
            <InfoHint label="About password protection">
              Passwords are stored hashed and can be changed or removed anytime
              from link settings.
            </InfoHint>
          </DialogTitle>
          <DialogDescription>
            Visitors must enter this password before being redirected.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-1.5">
          <div
            className="flex items-center gap-1.5"
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault()
                commit()
              }
            }}
          >
            <PasswordInput
              value={draft}
              onChange={setDraft}
              visible={visible}
              onVisibleChange={setVisible}
              placeholder="Enter a password"
            />
            <Button
              type="button"
              variant="outline"
              className="shrink-0"
              onClick={() => {
                trackUiAction("password_suggested")
                setDraft(suggestPassword())
                setVisible(true)
              }}
            >
              <Dices data-icon="inline-start" />
              Suggest
            </Button>
          </div>
          <p className="text-[13px] text-muted-foreground/75">
            At least 8 characters with a letter, a number, and @ or a period.
          </p>
        </div>

        <div className="flex items-center justify-between gap-2 pt-1">
          <div>
            {draft && (
              <Button
                type="button"
                variant="ghost"
                onClick={() => setDraft("")}
              >
                Clear
              </Button>
            )}
          </div>
          <Button type="button" onClick={commit}>
            Apply
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  )
}

function GeoSubDialog({
  open,
  onOpenChange,
  initial,
  onSave,
}: {
  open: boolean
  onOpenChange: (v: boolean) => void
  initial: GeoRuleDraft[]
  onSave: (rules: GeoRuleDraft[]) => void
}) {
  const [draft, setDraft] = React.useState<GeoRuleDraft[]>(initial)
  React.useEffect(() => {
    if (open) {
      setDraft(initial.length ? initial : [{ country: "", url: "" }])
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open])

  const problem = geoRulesProblem(draft)
  const hasAny = draft.some((r) => r.country || r.url.trim())

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="gap-5 p-6 sm:max-w-[640px]">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-1.5">
            Geo targeting
            <InfoHint label="How geo targeting works">
              Matches the visitor&apos;s country at redirect time. One rule per
              country, up to 50; everyone else follows the main destination.
            </InfoHint>
            <FeatureMark feature="geo_targeting" />
          </DialogTitle>
          <DialogDescription>
            Send visitors to a different URL based on their country.
          </DialogDescription>
        </DialogHeader>

        <Velvet feature="geo_targeting">
          <GeoRulesEditor
            rules={draft}
            onChange={setDraft}
            hideHeader
            scrollRows
          />
        </Velvet>

        <div className="flex items-center justify-between gap-2 pt-1">
          <div>
            {hasAny && (
              <Button
                type="button"
                variant="ghost"
                onClick={() => setDraft([{ country: "", url: "" }])}
              >
                Clear
              </Button>
            )}
          </div>
          <Button
            type="button"
            disabled={Boolean(problem)}
            onClick={() => {
              onSave(draft)
              onOpenChange(false)
            }}
          >
            Apply
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  )
}

function AbSubDialog({
  open,
  onOpenChange,
  initial,
  onSave,
}: {
  open: boolean
  onOpenChange: (v: boolean) => void
  initial: VariantDraft[]
  onSave: (variants: VariantDraft[]) => void
}) {
  const [draft, setDraft] = React.useState<VariantDraft[]>(initial)
  React.useEffect(() => {
    if (open) {
      setDraft(initial.length ? initial : [{ url: "", weight: "" }])
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open])

  const total = variantTotal(draft)
  const problem = variantsProblem(draft)
  const hasAny = draft.some((v) => v.url.trim() || v.weight.trim())

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="gap-5 p-6 sm:max-w-[640px]">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-1.5">
            A/B testing
            <InfoHint label="How A/B testing works">
              Split clicks by percentage weight across alternate URLs. Any
              remaining share goes to the main destination, and stats stay
              per-variant.
            </InfoHint>
            <FeatureMark feature="ab_variants" />
          </DialogTitle>
          <DialogDescription>
            Split traffic by weight across alternate destinations.
          </DialogDescription>
        </DialogHeader>

        <Velvet feature="ab_variants">
          <VariantsEditor
            variants={draft}
            onChange={setDraft}
            hideHeader
            scrollRows
          />
        </Velvet>

        {problem && <p className="text-[13px] text-destructive">{problem}</p>}

        <div className="flex items-center justify-between gap-2 pt-1">
          <div>
            {hasAny && (
              <Button
                type="button"
                variant="ghost"
                onClick={() => setDraft([{ url: "", weight: "" }])}
              >
                Clear
              </Button>
            )}
          </div>
          <Button
            type="button"
            disabled={total > 100 || Boolean(problem)}
            onClick={() => {
              onSave(draft)
              onOpenChange(false)
            }}
          >
            Apply
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  )
}

function QrSubDialog({
  open,
  onOpenChange,
  shortUrl,
  displayUrl,
  initial,
  qr,
  onSave,
}: {
  open: boolean
  onOpenChange: (v: boolean) => void
  shortUrl: string
  displayUrl: string
  initial: QrDesign | null
  qr: ReturnType<typeof useQrBase>
  onSave: (design: QrDesign | null) => void
}) {
  const [draft, setDraft] = React.useState<QrDesign | null>(initial)
  React.useEffect(() => {
    if (open) setDraft(initial)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open])

  const editDraft = useTrackedEdit((patch) =>
    setDraft((prev) => ({ ...(prev ?? qr.base), ...patch }))
  )
  const rendered = qr.render(draft ?? qr.base)
  const problem =
    draft !== null ? qrScanProblem(draft.fgColor, QR_BG_COLOR) : null
  const isCustom = draft !== null && !isDefaultQrDesign(rendered)

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="gap-5 p-6 sm:max-w-[580px]">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-1.5">
            QR code
            <InfoHint label="About QR code">
              Saved style applies to downloaded PNG, SVG, and JPEG exports for
              this link.
            </InfoHint>
          </DialogTitle>
          <DialogDescription>
            Customize how this link&apos;s QR code looks. Scans land in this
            link&apos;s analytics.
          </DialogDescription>
        </DialogHeader>

        <QrEditor
          shortUrl={shortUrl}
          displayUrl={displayUrl}
          design={rendered}
          edit={editDraft}
          feature={qr.feature}
          logos={qr.logos}
          showUrl
        />

        <div className="flex items-center justify-between gap-2 pt-1">
          <div>
            {isCustom && (
              <Button
                type="button"
                variant="ghost"
                onClick={() => setDraft(null)}
              >
                <RotateCcw data-icon="inline-start" />
                Reset to default
              </Button>
            )}
          </div>
          <Button
            type="button"
            disabled={Boolean(problem)}
            onClick={() => {
              onSave(draft)
              onOpenChange(false)
            }}
          >
            Apply
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  )
}

function MetaSubDialog({
  open,
  onOpenChange,
  initial,
  initialCustomized,
  source,
  loading,
  notice,
  domain,
  alias,
  onSave,
}: {
  open: boolean
  onOpenChange: (v: boolean) => void
  initial: MetaDraft
  initialCustomized: boolean
  source: MetaDraft
  loading: boolean
  notice: ReturnType<typeof metaFetchNotice> | null
  domain: string
  alias: string
  onSave: (meta: MetaDraft, customized: boolean) => void
}) {
  const [draft, setDraft] = React.useState<MetaDraft>(initial)
  const [customized, setCustomized] = React.useState(initialCustomized)
  React.useEffect(() => {
    if (open) {
      setDraft(initial)
      setCustomized(initialCustomized)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open])

  const displayed = customized ? draft : source
  const problem = customized ? metaTagsProblem(draft) : null

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="gap-5 p-6 sm:max-w-[880px]">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-1.5">
            Social preview
            <InfoHint label="About social preview">
              Overrides the destination page&apos;s Open Graph card when shared
              on X, Slack, Discord, WhatsApp, and LinkedIn.
            </InfoHint>
            <FeatureMark feature="custom_meta_tags" />
          </DialogTitle>
          <DialogDescription>
            Customize the title, description, and image shown when this link is
            shared.
          </DialogDescription>
        </DialogHeader>

        <div className="-m-1 max-h-[70vh] overflow-y-auto p-1">
          <Velvet feature="custom_meta_tags">
            <MetaTagsEditor
              value={displayed}
              onChange={(v) => {
                setDraft(v)
                setCustomized(true)
              }}
              domain={domain}
              alias={alias}
              preview="side"
              loading={!customized && loading}
              notice={!customized ? notice : null}
              problem={problem}
              source={customized ? source : undefined}
            />
          </Velvet>
        </div>

        <div className="flex items-center justify-between gap-2 pt-1">
          <div>
            {customized && (
              <Button
                type="button"
                variant="ghost"
                onClick={() => {
                  setDraft(emptyMetaDraft())
                  setCustomized(false)
                }}
              >
                <RotateCcw data-icon="inline-start" />
                Reset to destination
              </Button>
            )}
          </div>
          <Button
            type="button"
            disabled={Boolean(problem)}
            onClick={() => {
              onSave(draft, customized)
              onOpenChange(false)
            }}
          >
            Apply
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  )
}

/* ----------------------------------------------------------- main composer */

export function LinkComposer() {
  const router = useRouter()
  const pathname = usePathname()
  const queryClient = useQueryClient()
  const [open, setOpen] = React.useState(false)
  const [sub, setSub] = React.useState<SubDialogKind | null>(null)
  const [platform, setPlatform] = React.useState<MetaPlatform>("x")
  // The composer outlives its dialog (mounted in the dashboard layout), so
  // it can host the QR modal the create toast opens.
  const [qrFor, setQrFor] = React.useState<ShortUrl | null>(null)
  const optionUse = useCreateOptionTracker("composer")

  const openRef = React.useRef(false)
  const suppressChipTooltipUntilRef = React.useRef(0)
  const closeSub = React.useCallback(() => {
    suppressChipTooltipUntilRef.current = performance.now() + 250
    setSub(null)
  }, [])

  React.useEffect(() => {
    openRef.current = open
    if (open) trackUiAction("composer_opened")
    window.dispatchEvent(new CustomEvent(STATE_EVENT, { detail: open }))
  }, [open])

  const openSub = (kind: SubDialogKind) => {
    trackUiAction("composer_tab_opened", kind)
    setSub(kind)
  }

  // Backend-gated capabilities: hidden features simply don't exist here;
  // locked ones keep their place and render with the Pro mark / Velvet.
  const geoState = useFeature("geo_targeting")
  const showGeo = geoState !== "hidden"
  const geoLocked = geoState === "locked"
  const showScheduling = useFeature("link_scheduling") !== "hidden"
  const showFallback = useFeature("expired_fallback") !== "hidden"
  const abState = useFeature("ab_variants")
  const showVariants = abState !== "hidden"
  const abLocked = abState === "locked"
  const metaState = useFeature("custom_meta_tags")
  const showMeta = metaState !== "hidden"
  const metaEnabled = metaState === "enabled"
  const showDomains = useFeature("custom_domains") === "enabled"

  const [longUrl, setLongUrl] = React.useState("")
  const [alias, setAlias] = React.useState("")
  const autoAliasRef = React.useRef<{ code: string; retries: number } | null>(
    null
  )
  const [domain, setDomain] = React.useState("spoo.me")
  const [knownActiveDomain, setKnownActiveDomain] = React.useState<
    string | null
  >(null)
  const [password, setPassword] = React.useState("")
  const [passwordVisible, setPasswordVisible] = React.useState(false)
  const [expiry, setExpiry] = React.useState("")
  const [qrDesign, setQrDesign] = React.useState<QrDesign | null>(null)
  const qr = useQrBase()
  const [startsAt, setStartsAt] = React.useState("")
  const [preStartUrl, setPreStartUrl] = React.useState("")
  const [maxClicks, setMaxClicks] = React.useState("")
  const [fallbackUrl, setFallbackUrl] = React.useState("")
  const [geoRules, setGeoRules] = React.useState<GeoRuleDraft[]>([
    { country: "", url: "" },
  ])
  const [variants, setVariants] = React.useState<VariantDraft[]>([
    { url: "", weight: "" },
  ])
  const [meta, setMeta] = React.useState<MetaDraft>(emptyMetaDraft())
  const [metaCustomized, setMetaCustomized] = React.useState(false)
  const [blockBots, setBlockBots] = React.useState(false)
  const [privateStats, setPrivateStats] = React.useState(false)
  const [tagIds, setTagIds] = React.useState<string[]>([])
  const [serverUrlError, setServerUrlError] = React.useState<{
    url: string
    message: string
  } | null>(null)
  const [serverFallbackError, setServerFallbackError] = React.useState<{
    url: string
    message: string
  } | null>(null)

  const [debouncedUrl, setDebouncedUrl] = React.useState("")
  React.useEffect(() => {
    const t = setTimeout(() => {
      setDebouncedUrl(normalizeUrl(longUrl))
    }, 600)
    return () => clearTimeout(t)
  }, [longUrl])
  const metaFetchUrl =
    debouncedUrl.startsWith("https://") && !urlProblem(debouncedUrl)
      ? debouncedUrl
      : null
  const destMeta = useQuery({
    queryKey: ["url-metadata", metaFetchUrl],
    queryFn: () => fetchUrlMetadata(metaFetchUrl!),
    enabled: open && metaEnabled && Boolean(metaFetchUrl),
    staleTime: 10 * 60_000,
    retry: false,
    refetchOnWindowFocus: false,
  })

  const metaSource = prefillDraftOf(destMeta.data)
  const displayedMeta = metaCustomized ? meta : metaSource
  const metaMirroring =
    !metaCustomized && destMeta.isSuccess && prefillHasData(destMeta.data)
  const metaNotice =
    !metaCustomized && destMeta.isError ? metaFetchNotice(destMeta.error) : null

  const reset = () => {
    setSub(null)
    setLongUrl("")
    setAlias("")
    autoAliasRef.current = null
    setDomain("spoo.me")
    setKnownActiveDomain(null)
    setPassword("")
    setPasswordVisible(false)
    setExpiry("")
    setStartsAt("")
    setPreStartUrl("")
    setMaxClicks("")
    setFallbackUrl("")
    setServerFallbackError(null)
    setGeoRules([{ country: "", url: "" }])
    setVariants([{ url: "", weight: "" }])
    setMeta(emptyMetaDraft())
    setMetaCustomized(false)
    setBlockBots(false)
    setPrivateStats(false)
    setTagIds([])
    setQrDesign(null)
    setDebouncedUrl("")
    setServerUrlError(null)
    setServerAliasError(null)
    optionUse.reset()
  }

  const currentDraft = (): ComposerDraft => ({
    tab: sub ?? "basic",
    longUrl,
    alias,
    domain,
    expiry,
    startsAt,
    preStartUrl,
    maxClicks,
    fallbackUrl,
    geoRules,
    variants,
    meta,
    metaCustomized,
    blockBots,
    privateStats,
    tagIds,
    qrDesign,
  })

  function applyDraft(d: ComposerDraft) {
    setSub(subDialogFromTab(d.tab))
    setLongUrl(d.longUrl)
    setAlias(d.alias)
    setDomain(d.domain)
    setExpiry(d.expiry)
    setStartsAt(d.startsAt)
    setPreStartUrl(d.preStartUrl)
    setMaxClicks(d.maxClicks)
    setFallbackUrl(d.fallbackUrl)
    setGeoRules(d.geoRules)
    setVariants(d.variants)
    setMeta(d.meta)
    setMetaCustomized(d.metaCustomized)
    setBlockBots(d.blockBots)
    setPrivateStats(d.privateStats)
    setTagIds(d.tagIds)
    setQrDesign(d.qrDesign ?? null)
  }

  React.useEffect(() => {
    const onOpen = (e: Event) => {
      const preset = (e as CustomEvent<ComposerPreset | undefined>).detail
      if (preset?.draft) {
        autoAliasRef.current = null
        applyDraft(preset.draft)
      } else if (!openRef.current) {
        const code = suggestRandomCode()
        autoAliasRef.current = { code, retries: 0 }
        setAlias(code)
      }
      if (preset?.longUrl) setLongUrl(preset.longUrl)
      if (preset?.tab) setSub(subDialogFromTab(preset.tab))
      if (preset?.domain) {
        setDomain(preset.domain)
        if (preset.domain !== "spoo.me") setKnownActiveDomain(preset.domain)
      } else if (!preset?.draft) {
        const id = pathname.match(/^\/dashboard\/domains\/([^/]+)$/)?.[1]
        const dom = id
          ? queryClient.getQueryData<CustomDomain>(["domains", id])
          : undefined
        if (dom?.status === "ACTIVE") {
          setDomain(dom.fqdn)
          setKnownActiveDomain(dom.fqdn)
        }
      }
      setOpen(true)
    }
    window.addEventListener(OPEN_EVENT, onOpen)
    return () => window.removeEventListener(OPEN_EVENT, onOpen)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pathname, queryClient])

  // Back from checkout or /upgrade/welcome: reopen parked drafts or queued composer launches.
  React.useEffect(() => {
    if (!pathname.startsWith("/dashboard")) return
    const parked = takeComposerDraft()
    if (parked) {
      queuedPreset = null
      openLinkComposer({ draft: parked })
      return
    }
    if (queuedPreset) {
      if (Date.now() > queuedPreset.expiresAt) {
        queuedPreset = null
        return
      }
      if (pathname === queuedPreset.targetPath) {
        const next = queuedPreset.preset
        queuedPreset = null
        openLinkComposer(next)
      }
    }
  }, [pathname])

  const domains = useQuery({
    queryKey: ["domains"],
    queryFn: listCustomDomains,
    enabled: open && showDomains,
    staleTime: 60_000,
  })
  const customDomains = new Set(
    domains.data?.items
      .filter((d) => d.status === "ACTIVE")
      .map((d) => d.fqdn) ?? []
  )
  if (knownActiveDomain) customDomains.add(knownActiveDomain)
  const activeDomains = ["spoo.me", ...customDomains]
  const domainReadyForCheck = domain === "spoo.me" || customDomains.has(domain)

  const aliasVerdict = useAliasCheck({
    alias,
    domain:
      domain !== "spoo.me" && customDomains.has(domain) ? domain : undefined,
    enabled: open && domainReadyForCheck,
  })
  React.useEffect(() => {
    const auto = autoAliasRef.current
    if (
      !auto ||
      auto.code !== alias ||
      auto.retries >= 3 ||
      aliasVerdict.state !== "problem" ||
      (aliasVerdict.reason !== "taken" && aliasVerdict.reason !== "reserved")
    )
      return
    let nextCode = suggestRandomCode()
    while (nextCode === alias) nextCode = suggestRandomCode()
    autoAliasRef.current = { code: nextCode, retries: auto.retries + 1 }
    setAlias(nextCode)
  }, [alias, aliasVerdict])
  const [serverAliasError, setServerAliasError] = React.useState<{
    alias: string
    domain: string
    message: string
  } | null>(null)
  const aliasGraphemes = countGraphemes(alias)
  const aliasServerMsg =
    serverAliasError &&
    serverAliasError.alias === alias &&
    serverAliasError.domain === domain
      ? serverAliasError.message
      : null
  const acceptedEmoji = useAcceptedEmoji()
  const generateEmoji = useGenerateEmoji()
  const isAutoAlias = autoAliasRef.current?.code === alias && alias !== ""
  const aliasHint =
    aliasVerdict.state === "available"
      ? `${domain}/${alias} is available.`
      : aliasVerdict.state === "problem"
        ? aliasVerdict.reason === "emoji_policy"
          ? emojiPolicyHint(alias, acceptedEmoji)
          : aliasVerdict.message
        : isAutoAlias
          ? "Random code ready, or type your own."
          : "Leave empty to assign a random code on create."

  const geoPayload = completeGeoRules(geoRules)
  const geoCount = Object.keys(geoPayload).length
  const geoProblem = geoRulesProblem(geoRules)
  const capSet = CLICK_CAP_RE.test(maxClicks.trim())
  const maxClicksProblem =
    maxClicks.trim() !== "" && !capSet ? CLICK_CAP_PROBLEM : null
  const fallbackActive = (expiry !== "" || capSet) && fallbackUrl.trim() !== ""
  const fallbackProblem = fallbackActive
    ? (urlProblem(fallbackUrl) ??
      (serverFallbackError?.url === normalizeUrl(fallbackUrl)
        ? serverFallbackError.message
        : null))
    : null
  const variantPayload = completeVariants(variants)
  const abProblem = variantsProblem(variants)
  const metaPayload = metaCustomized ? metaTagsOf(meta) : undefined
  const metaProblem = metaCustomized ? metaTagsProblem(meta) : null
  const weights = variantTotal(variants)
  const createdById = React.useRef<Map<string, ShortUrl>>(new Map())

  const create = useMutation({
    mutationFn: ({ input }: { input: ShortenInput; isCustomAlias: boolean }) =>
      shorten(input),
    onSuccess: (created, { input, isCustomAlias }) => {
      trackLinkCreated(input, "composer", { isCustomAlias })
      queryClient.invalidateQueries({ queryKey: ["urls"] })
      if (input.tag_ids?.length)
        queryClient.invalidateQueries({ queryKey: ["tags"] })
      queryClient.invalidateQueries({ queryKey: ["stats"] })
      setOpen(false)
      reset()
      createdById.current.set(created.id, created)
      notifyLinkCreated(created.short_url, () =>
        setQrFor(createdById.current.get(created.id) ?? created)
      )
    },
    onError: (err, { input, isCustomAlias }) => {
      if (
        err instanceof SpooApiError &&
        (err.field === "alias" || err.status === 409)
      ) {
        setSub(null)
        if (
          !isCustomAlias &&
          input.alias &&
          autoAliasRef.current?.code === alias
        ) {
          let nextCode = suggestRandomCode()
          while (nextCode === alias) nextCode = suggestRandomCode()
          autoAliasRef.current = { code: nextCode, retries: 0 }
          setAlias(nextCode)
          toast.info(
            "That random code was just taken. Generated a fresh one; click Create link again."
          )
          return
        }
        setServerAliasError({ alias, domain, message: err.message })
      } else if (err instanceof SpooApiError && err.field === "long_url") {
        setSub(null)
        setServerUrlError({
          url: normalizeUrl(longUrl),
          message:
            err.message === "URL is blocked"
              ? "That destination is blocked on spoo.me."
              : err.message,
        })
      } else if (
        err instanceof SpooApiError &&
        err.field === "expired_redirect_url"
      ) {
        setServerFallbackError({
          url: normalizeUrl(fallbackUrl),
          message:
            err.message === "URL is blocked"
              ? "That fallback is blocked on spoo.me."
              : err.message,
        })
        setSub("schedule")
      } else {
        toast.error(
          err instanceof Error ? err.message : "Couldn't create the link"
        )
      }
    },
  })

  const preStartProblem =
    startsAt && preStartUrl.trim() ? urlProblem(preStartUrl) : null
  const startDate = startsAt ? new Date(startsAt) : null
  const expiryDate = expiry ? new Date(expiry) : null
  const orderProblem =
    startDate && expiryDate && expiryDate <= startDate
      ? "Expiration must be after the go-live time."
      : null
  const startPassed =
    startDate && startDate.getTime() <= Date.now()
      ? "The go-live time has already passed."
      : null
  const scheduleProblem =
    startPassed ||
    orderProblem ||
    preStartProblem ||
    maxClicksProblem ||
    fallbackProblem
  const qrProblem =
    qrDesign !== null ? qrScanProblem(qrDesign.fgColor, QR_BG_COLOR) : null

  const canCreate =
    longUrl.trim() !== "" &&
    !urlProblem(longUrl) &&
    !create.isPending &&
    weights <= 100 &&
    !abProblem &&
    !geoProblem &&
    !scheduleProblem &&
    !metaProblem &&
    !qrProblem &&
    (alias === "" ||
      aliasVerdict.state === "available" ||
      aliasVerdict.state === "checking" ||
      aliasVerdict.state === "unknown")

  const { blocked } = useProGate([
    ...(geoCount ? (["geo_targeting"] as const) : []),
    ...(variantPayload.length ? (["ab_variants"] as const) : []),
    ...(metaPayload ? (["custom_meta_tags"] as const) : []),
    ...(startsAt ? (["link_scheduling"] as const) : []),
    ...(fallbackActive ? (["expired_fallback"] as const) : []),
  ])
  const [upsellOpen, setUpsellOpen] = React.useState(false)

  const submit = () => {
    if (blocked.length) {
      setUpsellOpen(true)
      return
    }
    if (!canCreate) return
    const isCustomAlias = autoAliasRef.current === null && alias.trim() !== ""
    create.mutate({
      isCustomAlias,
      input: {
        long_url: normalizeUrl(longUrl),
        ...(alias ? { alias } : {}),
        ...(domain !== "spoo.me" ? { domain } : {}),
        ...(password ? { password } : {}),
        ...(expiry
          ? { expire_after: Math.floor(new Date(expiry).getTime() / 1000) }
          : {}),
        ...(startsAt
          ? { starts_at: Math.floor(new Date(startsAt).getTime() / 1000) }
          : {}),
        ...(startsAt && preStartUrl.trim()
          ? { pre_start_url: normalizeUrl(preStartUrl) }
          : {}),
        ...(maxClicks ? { max_clicks: Number(maxClicks) } : {}),
        ...(fallbackActive
          ? { expired_redirect_url: normalizeUrl(fallbackUrl) }
          : {}),
        ...(blockBots ? { block_bots: true } : {}),
        ...(privateStats ? { private_stats: true } : {}),
        ...(geoCount ? { geo_rules: geoPayload } : {}),
        ...(variantPayload.length ? { ab_variants: variantPayload } : {}),
        ...(metaPayload ? { meta_tags: metaPayload } : {}),
        ...(tagIds.length ? { tag_ids: tagIds } : {}),
        ...(qrDesign ? { qr_style: styleFromDesign(qrDesign) } : {}),
      },
    })
  }

  const normalized = normalizeUrl(longUrl)
  const destProblem =
    (longUrl.trim() && debouncedUrl === normalized
      ? urlProblem(longUrl)
      : null) ??
    (serverUrlError && serverUrlError.url === normalized
      ? serverUrlError.message
      : null)
  const showNormalization =
    longUrl.trim().length > 3 &&
    normalized !== longUrl.trim() &&
    looksLikeUrl(longUrl)

  const scheduleSet = Boolean(
    startsAt || preStartUrl || expiry || maxClicks || fallbackUrl
  )
  const scheduleBadge = maxClicks
    ? `${maxClicks}`
    : startsAt && expiry
      ? "Window"
      : undefined
  const activeOptionCount =
    (scheduleSet ? 1 : 0) +
    (password ? 1 : 0) +
    (geoCount > 0 ? 1 : 0) +
    (variantPayload.length > 0 ? 1 : 0) +
    (blockBots ? 1 : 0) +
    (privateStats ? 1 : 0)

  const hasAlias = alias.trim() !== ""
  const previewAlias = alias.trim() || "your-link"
  const previewShortUrl = `https://${domain}/${previewAlias}`
  const previewDisplayUrl = hasAlias
    ? `${domain}/${alias.trim()}`
    : "Short link assigned on create"
  const renderedQr = qr.render(qrDesign ?? qr.base)

  const optionChips: {
    key: string
    label: string
    tooltip?: string
    badge?: string
    icon: React.ElementType
    featureMark?: React.ReactNode
    active: boolean
    hasError?: boolean
    onClick: () => void
  }[] = [
    {
      key: "schedule",
      label: "Schedule & limits",
      tooltip: "Set a go-live time, expiration date, or click cap.",
      badge: scheduleBadge,
      icon: CalendarClock,
      active: scheduleSet,
      hasError: Boolean(scheduleProblem),
      onClick: () => openSub("schedule"),
    },
    {
      key: "password",
      label: "Password",
      tooltip: "Require a password before redirecting visitors.",
      icon: KeyRound,
      active: password !== "",
      onClick: () => openSub("password"),
    },
    ...(showGeo
      ? [
          {
            key: "geo",
            label: "Geo targeting",
            tooltip: geoLocked
              ? undefined
              : "Send visitors to different URLs based on their country.",
            badge: geoCount > 0 ? `${geoCount}` : undefined,
            icon: Globe,
            featureMark: <FeatureMark feature="geo_targeting" />,
            active: geoCount > 0,
            hasError: Boolean(geoProblem),
            onClick: () => openSub("geo"),
          },
        ]
      : []),
    ...(showVariants
      ? [
          {
            key: "ab",
            label: "A/B testing",
            tooltip: abLocked
              ? undefined
              : "Split clicks by percentage across multiple destination URLs.",
            badge:
              variantPayload.length > 0
                ? `${variantPayload.length}`
                : undefined,
            icon: Shuffle,
            featureMark: <FeatureMark feature="ab_variants" />,
            active: variantPayload.length > 0,
            hasError: weights > 100,
            onClick: () => openSub("ab"),
          },
        ]
      : []),
    {
      key: "bots",
      label: "Block bots",
      tooltip:
        "Ignore clicks from known crawlers, link unfurlers, and automated scanners.",
      icon: Shield,
      active: blockBots,
      onClick: () => {
        const next = !blockBots
        optionUse.note("block_bots", next)
        setBlockBots(next)
      },
    },
    {
      key: "private",
      label: "Private stats",
      tooltip:
        "Hide this link's public stats page so only you can view its analytics.",
      icon: Lock,
      active: privateStats,
      onClick: () => {
        const next = !privateStats
        optionUse.note("private_stats", next)
        setPrivateStats(next)
      },
    },
  ]

  return (
    <>
      <Dialog
        open={open}
        onOpenChange={(v) => {
          setOpen(v)
          if (!v) reset()
        }}
      >
        <DialogContent
          className="gap-6 p-6 sm:max-w-[960px]"
          onKeyDown={(e) => {
            if (sub !== null || upsellOpen) return
            if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) {
              e.preventDefault()
              submit()
            }
          }}
        >
          <DialogHeader>
            <DialogTitle className="text-xl">New link</DialogTitle>
            <DialogDescription>
              Paste a destination to start. Everything else is optional.
            </DialogDescription>
          </DialogHeader>

          {/* 2-pane body */}
          <div className="-m-1 grid max-h-[72dvh] grid-cols-1 gap-8 overflow-y-auto p-1 sm:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)]">
            {/* Left pane: core fields + discoverable options */}
            <div className="min-w-0 space-y-5">
              <Field
                label="Destination"
                info={
                  <InfoHint label="About destination URL">
                    The full URL visitors are redirected to when they open your
                    short link.
                  </InfoHint>
                }
                error={destProblem}
                hint={showNormalization ? `Saved as ${normalized}` : undefined}
              >
                <Textarea
                  value={longUrl}
                  onChange={(e) =>
                    setLongUrl(e.target.value.replace(/\n/g, ""))
                  }
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault()
                      submit()
                    }
                  }}
                  placeholder="https://example.com/some/very/long/url"
                  spellCheck={false}
                  autoComplete="off"
                  autoFocus
                  rows={3}
                  className="field-sizing-content max-h-40 min-h-20 resize-none font-mono text-[13px] leading-5"
                />
              </Field>

              <Field
                label="Short link"
                info={
                  <InfoHint label="About short link">
                    Pick a domain and edit the code, or roll a new random code
                    with the dice menu.
                  </InfoHint>
                }
                error={aliasServerMsg}
                hint={aliasHint}
              >
                <div className="flex items-center gap-1.5">
                  <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                      <button
                        type="button"
                        aria-label="Choose a domain"
                        className="flex h-10 max-w-[180px] shrink-0 cursor-pointer items-center gap-2 rounded-lg border border-input bg-transparent px-3 font-medium font-mono text-[13px] text-foreground outline-none transition-colors duration-150 hover:bg-muted focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 aria-expanded:bg-muted dark:bg-input/30"
                      >
                        <Globe className="size-4 shrink-0 text-muted-foreground" />
                        <span className="truncate">{domain}</span>
                        <ChevronDown className="size-3.5 shrink-0 text-muted-foreground" />
                      </button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="start" className="min-w-56">
                      {activeDomains.map((d) => (
                        <DropdownMenuItem
                          key={d}
                          onSelect={() => {
                            optionUse.note("domain", d !== "spoo.me")
                            setDomain(d)
                          }}
                        >
                          <span className="font-mono text-xs">{d}</span>
                          {d === domain && (
                            <Check className="ml-auto size-3.5" />
                          )}
                        </DropdownMenuItem>
                      ))}
                      <DropdownMenuSeparator />
                      <DropdownMenuItem
                        onSelect={() => {
                          setOpen(false)
                          reset()
                          router.push(
                            showDomains
                              ? "/dashboard/domains"
                              : "/upgrade?from=custom_domains&return=%2Fdashboard%2Flinks"
                          )
                        }}
                      >
                        <Plus className="size-3.5" />
                        <span className="text-[13px]">Use your own domain</span>
                        {!showDomains && <ProMark className="ml-auto" />}
                      </DropdownMenuItem>
                    </DropdownMenuContent>
                  </DropdownMenu>

                  <div className="flex h-10 min-w-0 flex-1 items-stretch rounded-lg border border-input bg-transparent transition-colors focus-within:border-ring focus-within:ring-3 focus-within:ring-ring/50 dark:bg-input/30 dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.03)]">
                    <div className="relative min-w-0 flex-1">
                      <Input
                        value={alias}
                        onChange={(e) => {
                          const v = e.target.value.replace(/\s+/g, "")
                          autoAliasRef.current = null
                          optionUse.note("alias", v !== "")
                          setAlias(v)
                        }}
                        onKeyDown={(e) => {
                          if (e.key === "Enter") submit()
                        }}
                        placeholder="custom-alias"
                        spellCheck={false}
                        autoComplete="off"
                        className="h-full rounded-none border-0 pr-8 font-mono text-xs shadow-none focus-visible:border-0 focus-visible:ring-0 dark:bg-transparent dark:shadow-none"
                      />
                      <span className="absolute top-1/2 right-2.5 -translate-y-1/2">
                        {aliasVerdict.state === "checking" && (
                          <LoaderCircle className="size-3.5 animate-spin text-muted-foreground" />
                        )}
                        {aliasVerdict.state === "available" && (
                          <Check className="size-3.5 text-live" />
                        )}
                        {(aliasVerdict.state === "problem" ||
                          aliasServerMsg) && (
                          <CircleAlert className="size-3.5 text-destructive" />
                        )}
                      </span>
                    </div>
                  </div>

                  <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                      <Button
                        type="button"
                        variant="outline"
                        size="icon"
                        className="shrink-0"
                        aria-label="Suggest an alias"
                      >
                        <Dices />
                      </Button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end">
                      <DropdownMenuItem
                        onSelect={() => {
                          trackUiAction("alias_suggested", "random")
                          optionUse.note("alias", false)
                          const code = suggestRandomCode()
                          autoAliasRef.current = { code, retries: 0 }
                          setAlias(code)
                        }}
                      >
                        Random code
                      </DropdownMenuItem>
                      <DropdownMenuItem
                        onSelect={() => {
                          trackUiAction("alias_suggested", "words")
                          autoAliasRef.current = null
                          optionUse.note("alias", true)
                          setAlias(suggestAlias())
                        }}
                      >
                        Suggest words
                      </DropdownMenuItem>
                      <DropdownMenuItem
                        onSelect={() => {
                          trackUiAction("alias_suggested", "emoji")
                          autoAliasRef.current = null
                          optionUse.note("alias", true)
                          setAlias(
                            suggestEmojiAlias(3, generateEmoji ?? undefined)
                          )
                        }}
                      >
                        Suggest emoji
                      </DropdownMenuItem>
                    </DropdownMenuContent>
                  </DropdownMenu>

                  <EmojiPicker
                    remaining={15 - aliasGraphemes}
                    onPick={(emoji) => {
                      autoAliasRef.current = null
                      optionUse.note("alias", true)
                      setAlias((a) => a.replace(/\s+/g, "") + emoji)
                    }}
                  />
                </div>
              </Field>

              <Field
                label="Tags"
                info={
                  <InfoHint label="About tags">
                    Group related links to filter them and view combined
                    analytics.
                  </InfoHint>
                }
              >
                <TagPicker
                  selected={tagIds}
                  onChange={(next) => {
                    optionUse.note("tags", next.length > 0)
                    setTagIds(next)
                  }}
                />
              </Field>

              <div className="space-y-2.5 pt-1">
                <div className="font-medium text-[13px] text-muted-foreground">
                  Options
                </div>
                <div className="flex flex-wrap gap-2">
                  {optionChips.map((c) => {
                    const Icon = c.icon
                    const button = (
                      <button
                        key={c.key}
                        type="button"
                        onClick={c.onClick}
                        onFocus={(e) => {
                          if (
                            performance.now() <
                            suppressChipTooltipUntilRef.current
                          ) {
                            suppressChipTooltipUntilRef.current = 0
                            e.preventDefault()
                            return
                          }
                          if (!e.currentTarget.matches(":focus-visible")) {
                            e.preventDefault()
                          }
                        }}
                        className={cn(
                          "inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-lg border px-3 text-[13px] transition-colors duration-150",
                          c.hasError
                            ? "border-destructive/60 bg-destructive/10 font-medium text-destructive"
                            : c.active
                              ? "border-foreground/30 bg-accent font-medium text-foreground dark:border-foreground/25"
                              : "border-border bg-transparent text-muted-foreground hover:bg-muted hover:text-foreground dark:border-input dark:bg-input/30 dark:hover:bg-input/50"
                        )}
                      >
                        {c.hasError ? (
                          <CircleAlert className="size-3.5 text-destructive" />
                        ) : c.active ? (
                          <Check className="size-3.5 text-foreground" />
                        ) : (
                          <Icon className="size-3.5" strokeWidth={1.75} />
                        )}
                        <span>{c.label}</span>
                        {c.badge ? (
                          <span className="font-mono text-muted-foreground text-xs">
                            {c.badge}
                          </span>
                        ) : (
                          c.featureMark
                        )}
                      </button>
                    )
                    if (!c.tooltip) return button
                    return (
                      <Tooltip key={c.key}>
                        <TooltipTrigger asChild>{button}</TooltipTrigger>
                        <TooltipContent>{c.tooltip}</TooltipContent>
                      </Tooltip>
                    )
                  })}
                </div>
              </div>
            </div>

            {/* Right pane: stacked live QR code + Social preview */}
            <div className="min-w-0 space-y-5">
              <div className="space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="flex items-center gap-1.5 font-medium text-foreground text-sm">
                    QR code
                    <InfoHint label="About QR code">
                      Live QR preview for your short link. Customize color,
                      logo, and dot style.
                    </InfoHint>
                  </span>
                  {hasAlias ? (
                    <Button
                      type="button"
                      variant="outline"
                      size="icon-sm"
                      aria-label="Edit QR code"
                      onClick={() => openSub("qr")}
                    >
                      <Pencil />
                    </Button>
                  ) : (
                    <Tooltip>
                      <TooltipTrigger asChild>
                        <span className="inline-flex">
                          <Button
                            type="button"
                            variant="outline"
                            size="icon-sm"
                            aria-label="Edit QR code"
                            disabled
                          >
                            <Pencil />
                          </Button>
                        </span>
                      </TooltipTrigger>
                      <TooltipContent>
                        Enter or generate a short link first.
                      </TooltipContent>
                    </Tooltip>
                  )}
                </div>
                {hasAlias ? (
                  <button
                    type="button"
                    onClick={() => openSub("qr")}
                    className={cn(
                      "flex w-full cursor-pointer items-center justify-center rounded-xl border bg-muted/30 py-4 transition-colors",
                      qrProblem
                        ? "border-destructive/60"
                        : "border-border/60 hover:border-foreground/25"
                    )}
                  >
                    <QrPreview
                      shortUrl={previewShortUrl}
                      design={renderedQr}
                      size={132}
                      className="p-2"
                    />
                  </button>
                ) : (
                  <div
                    className={cn(
                      "flex min-h-[182px] w-full flex-col items-center justify-center gap-2 rounded-xl border border-dashed bg-muted/30 px-4 py-6 text-center",
                      qrProblem ? "border-destructive/60" : "border-border/60"
                    )}
                  >
                    <QrCode
                      className="size-6 text-muted-foreground/55"
                      strokeWidth={1.5}
                    />
                    <p className="text-muted-foreground text-xs">
                      Enter a short link to preview its QR code
                    </p>
                    <button
                      type="button"
                      onClick={() => {
                        trackUiAction("alias_suggested", "random")
                        optionUse.note("alias", false)
                        const code = suggestRandomCode()
                        autoAliasRef.current = { code, retries: 0 }
                        setAlias(code)
                      }}
                      className="cursor-pointer font-medium text-foreground text-xs underline underline-offset-4 transition-colors hover:text-foreground/80"
                    >
                      Generate code
                    </button>
                  </div>
                )}
              </div>

              {showMeta && (
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="flex items-center gap-1.5 font-medium text-foreground text-sm">
                      Social preview
                      <InfoHint label="About social preview">
                        Control the title, description, and image shown when
                        this link is shared on social apps.
                      </InfoHint>
                      <FeatureMark feature="custom_meta_tags" />
                    </span>
                    <div className="flex items-center gap-1.5">
                      <Segmented
                        value={platform}
                        onChange={setPlatform}
                        options={SOCIAL_PLATFORMS}
                      />
                      <Button
                        type="button"
                        variant="outline"
                        size="icon-sm"
                        aria-label="Edit social preview"
                        onClick={() => openSub("meta")}
                      >
                        <Pencil />
                      </Button>
                    </div>
                  </div>
                  <MetaPreview
                    platform={platform}
                    title={displayedMeta.title}
                    description={displayedMeta.description}
                    image={displayedMeta.image}
                    color={displayedMeta.color}
                    domain={domain}
                    alias={previewAlias}
                  />
                  {!metaCustomized && destMeta.isFetching ? (
                    <p className="text-muted-foreground/75 text-xs">
                      Fetching destination preview...
                    </p>
                  ) : (
                    metaMirroring && (
                      <p className="text-muted-foreground/75 text-xs">
                        Fetched from destination
                      </p>
                    )
                  )}
                </div>
              )}
            </div>
          </div>

          {/* Footer */}
          <div className="flex items-center justify-between gap-3 pt-1">
            <span className="min-w-0 truncate text-[13px] text-muted-foreground">
              {scheduleProblem ? (
                <button
                  type="button"
                  onClick={() => openSub("schedule")}
                  className="cursor-pointer text-destructive underline underline-offset-4"
                >
                  {scheduleProblem}
                </button>
              ) : activeOptionCount > 0 ? (
                `${activeOptionCount} optional ${activeOptionCount === 1 ? "setting" : "settings"} active`
              ) : (
                "Quick create: press ⌘↵ anytime"
              )}
            </span>
            <div className="flex shrink-0 items-center gap-2">
              {blocked.length ? (
                <Button onClick={submit} className={PRO_BUTTON}>
                  <Crown data-icon="inline-start" />
                  Create with Pro
                </Button>
              ) : (
                <Button disabled={!canCreate} onClick={submit}>
                  {create.isPending && (
                    <LoaderCircle className="size-3.5 animate-spin" />
                  )}
                  Create link
                  <Kbd className="ml-1 border-primary-foreground/25 bg-primary-foreground/10 text-primary-foreground/80">
                    <CornerDownLeft className="size-2.5" />
                  </Kbd>
                </Button>
              )}
            </div>
          </div>

          <UpsellDialog
            trigger={{ kind: "features", features: blocked }}
            open={upsellOpen}
            onOpenChange={setUpsellOpen}
            onBeforeCheckout={() =>
              stashDraft({ kind: "composer", draft: currentDraft() })
            }
          />
        </DialogContent>
      </Dialog>

      {/* Focused sub-dialogs */}
      <ScheduleSubDialog
        open={sub === "schedule"}
        onOpenChange={(v) => !v && closeSub()}
        initial={{ startsAt, preStartUrl, expiry, maxClicks, fallbackUrl }}
        showScheduling={showScheduling}
        showFallback={showFallback}
        serverFallbackError={serverFallbackError}
        onSave={(next) => {
          optionUse.note("starts_at", next.startsAt !== "")
          optionUse.note("expiry", next.expiry !== "")
          optionUse.note("max_clicks", next.maxClicks !== "")
          optionUse.note("expired_redirect_url", next.fallbackUrl !== "")
          setStartsAt(next.startsAt)
          setPreStartUrl(next.preStartUrl)
          setExpiry(next.expiry)
          setMaxClicks(next.maxClicks)
          setFallbackUrl(next.fallbackUrl)
        }}
      />

      <PasswordSubDialog
        open={sub === "password"}
        onOpenChange={(v) => !v && closeSub()}
        initial={password}
        initialVisible={passwordVisible}
        onSave={(nextPw, nextVis) => {
          optionUse.note("password", nextPw !== "")
          setPassword(nextPw)
          setPasswordVisible(nextVis)
        }}
      />

      <GeoSubDialog
        open={sub === "geo"}
        onOpenChange={(v) => !v && closeSub()}
        initial={geoRules}
        onSave={(next) => {
          optionUse.note(
            "geo_rules",
            Object.keys(completeGeoRules(next)).length > 0
          )
          setGeoRules(next)
        }}
      />

      <AbSubDialog
        open={sub === "ab"}
        onOpenChange={(v) => !v && closeSub()}
        initial={variants}
        onSave={(next) => {
          optionUse.note("ab_variants", completeVariants(next).length > 0)
          setVariants(next)
        }}
      />

      <QrSubDialog
        open={sub === "qr" && hasAlias}
        onOpenChange={(v) => !v && closeSub()}
        shortUrl={previewShortUrl}
        displayUrl={previewDisplayUrl}
        initial={qrDesign}
        qr={qr}
        onSave={setQrDesign}
      />

      <MetaSubDialog
        open={sub === "meta"}
        onOpenChange={(v) => !v && closeSub()}
        initial={meta}
        initialCustomized={metaCustomized}
        source={metaSource}
        loading={destMeta.isFetching}
        notice={metaNotice}
        domain={domain}
        alias={previewAlias}
        onSave={(nextMeta, nextCustom) => {
          optionUse.note(
            "meta_tags",
            nextCustom && Boolean(metaTagsOf(nextMeta))
          )
          setMeta(nextMeta)
          setMetaCustomized(nextCustom)
        }}
      />

      {qrFor && (
        <QrModal
          open
          onOpenChange={(v) => {
            if (!v) setQrFor(null)
          }}
          shortUrl={qrFor.short_url}
          alias={qrFor.alias}
          link={qrFor}
          onSaved={(saved) => {
            setQrFor((prev) => {
              if (!prev || prev.id !== saved.id) return prev
              const next = { ...prev, qr_style: saved.qr_style }
              createdById.current.set(saved.id, next)
              return next
            })
          }}
        />
      )}
    </>
  )
}
