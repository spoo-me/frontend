"use client"

import * as React from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { useMutation, useQueryClient } from "@tanstack/react-query"
import {
  ArrowUpRight,
  Check,
  ChevronDown,
  CircleAlert,
  CornerDownLeft,
  Crown,
  Dices,
  Globe,
  KeyRound,
  LoaderCircle,
  Plus,
  X,
} from "lucide-react"
import { toast } from "sonner"

import { cn } from "@/lib/utils"
import { trackLinkUpdated, trackUiAction } from "@/lib/analytics"
import {
  sameTagIds,
  updateUrl,
  SpooApiError,
  type UpdateUrlInput,
  type UrlListItem,
} from "@/lib/api"
import { displayUrl } from "@/lib/format"
import { linkDetailPath } from "@/lib/link-detail"
import {
  CLICK_CAP_PROBLEM,
  CLICK_CAP_RE,
  normalizeUrl,
  urlProblem,
} from "@/lib/validation"
import { countGraphemes, suggestEmojiAlias } from "@/lib/emoji-alias"
import { emojiPolicyHint, useAliasCheck } from "@/hooks/use-alias-check"
import { useAcceptedEmoji, useGenerateEmoji } from "@/hooks/use-emoji-set"
import { useFeature } from "@/hooks/use-entitlements"
import { useProGate } from "@/hooks/use-pro-gate"
import { stashDraft, takeLinkDraft } from "@/lib/entitlements/draft-stash"
import { Velvet } from "@/components/shared/velvet"
import { QrSummaryCard } from "@/components/shared/qr-modal"
import { MetaPreviewSection } from "@/components/dashboard/links/meta-tags-modal"
import {
  AbTestingSection,
  GeoTargetingSection,
} from "@/components/dashboard/links/routing-modals"
import { FeatureMark, PRO_BUTTON, ProMark } from "@/components/plan/pro-mark"
import { UpsellDialog } from "@/components/plan/upsell-dialog"
import { Button } from "@/components/ui/button"
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog"
import { Input } from "@/components/ui/input"
import { UrlInput } from "@/components/dashboard/links/url-input"
import { DateTimeField } from "@/components/dashboard/date-time-field"
import { InfoHint } from "@/components/dashboard/info-hint"
import { Kbd } from "@/components/dashboard/kbd"
import { EmojiPicker } from "@/components/dashboard/links/emoji-picker"
import { PasswordInput } from "@/components/dashboard/password-input"
import { TagPicker, useTags } from "@/components/dashboard/tags/tag-picker"
import { Label } from "@/components/ui/label"
import { Switch } from "@/components/ui/switch"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"

function toLocalInputValue(d: Date) {
  const pad = (n: number) => String(n).padStart(2, "0")
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`
}

const WORDS =
  "amber basil cedar delta ember fable garnet hazel indigo juniper koala lumen maple nectar onyx pixel quartz raven sable tundra umber velvet willow zephyr".split(
    " "
  )
function randInt(bound: number) {
  const buf = new Uint32Array(1)
  const limit = Math.floor(4294967296 / bound) * bound
  do {
    crypto.getRandomValues(buf)
  } while (buf[0] >= limit)
  return buf[0] % bound
}
// Backend password validator requires a letter, digit, and "@" or ".".
function suggestPassword() {
  const pick = () => WORDS[randInt(WORDS.length)]
  return `${pick()}.${pick()}.${10 + randInt(89)}`
}
function suggestAlias() {
  return `${WORDS[randInt(WORDS.length)]}-${10 + randInt(89)}`
}

function diffTruncate(from: string, to: string, max = 16): [string, string] {
  if (from.length <= max && to.length <= max) return [from, to]
  let p = 0
  while (p < from.length && p < to.length && from[p] === to[p]) p++
  const start = Math.max(
    0,
    Math.min(p - 4, Math.max(from.length, to.length) - max)
  )
  const cut = (s: string) => {
    let out = s.slice(start)
    if (out.length > max) out = `${out.slice(0, max - 1)}…`
    return start > 0 ? `…${out}` : out
  }
  return [cut(from), cut(to)]
}

function formatWhen(unix: number) {
  return new Date(unix * 1000).toLocaleString(undefined, {
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
  })
}

type ChangeRow = { field: string; from: string; to: string }

function describeChanges(
  link: UrlListItem,
  patch: UpdateUrlInput,
  tagNameOf: (id: string) => string = (id) => id
): ChangeRow[] {
  const rows: ChangeRow[] = []
  const strip = (u: string) => u.replace(/^https?:\/\//, "")
  if (patch.long_url !== undefined) {
    const [from, to] = diffTruncate(
      strip(link.long_url ?? ""),
      strip(patch.long_url)
    )
    rows.push({ field: "Destination", from, to })
  }
  if (patch.alias !== undefined)
    rows.push({
      field: "Short link",
      from: `/${link.alias}`,
      to: `/${patch.alias}`,
    })
  if (patch.domain !== undefined)
    rows.push({
      field: "Domain",
      from: link.domain ?? "spoo.me",
      to: patch.domain ?? "spoo.me",
    })
  if (patch.password !== undefined)
    rows.push({
      field: "Password",
      from: link.password_set ? "••••••" : "none",
      to:
        patch.password === null
          ? "none"
          : link.password_set
            ? "replaced"
            : "••••••",
    })
  if (patch.starts_at !== undefined)
    rows.push({
      field: "Starts",
      from: link.starts_at ? formatWhen(link.starts_at) : "now",
      to: patch.starts_at ? formatWhen(patch.starts_at) : "now",
    })
  if (patch.pre_start_url !== undefined)
    rows.push({
      field: "Before it starts",
      from: link.pre_start_url
        ? displayUrl(link.pre_start_url)
        : "waiting page",
      to: patch.pre_start_url
        ? displayUrl(patch.pre_start_url)
        : "waiting page",
    })
  if (patch.expire_after !== undefined)
    rows.push({
      field: "Expires",
      from: link.expire_after ? formatWhen(link.expire_after) : "never",
      to: patch.expire_after ? formatWhen(patch.expire_after) : "never",
    })
  if (patch.max_clicks !== undefined)
    rows.push({
      field: "Max clicks",
      from: link.max_clicks != null ? String(link.max_clicks) : "unlimited",
      to: patch.max_clicks != null ? String(patch.max_clicks) : "unlimited",
    })
  if (patch.expired_redirect_url !== undefined)
    rows.push({
      field: "After it ends",
      from: link.expired_redirect_url
        ? displayUrl(link.expired_redirect_url)
        : "ended page",
      to: patch.expired_redirect_url
        ? displayUrl(patch.expired_redirect_url)
        : "ended page",
    })
  if (patch.block_bots !== undefined)
    rows.push({
      field: "Block bots",
      from: link.block_bots ? "on" : "off",
      to: patch.block_bots ? "on" : "off",
    })
  if (patch.private_stats !== undefined)
    rows.push({
      field: "Private stats",
      from: link.private_stats ? "on" : "off",
      to: patch.private_stats ? "on" : "off",
    })
  if (patch.tag_ids !== undefined)
    rows.push({
      field: "Tags",
      from: link.tags?.length
        ? link.tags.map((t) => t.name).join(", ")
        : "none",
      to: patch.tag_ids?.length
        ? patch.tag_ids.map(tagNameOf).join(", ")
        : "none",
    })
  return rows
}

/** Editable form state minus password, parked across /upgrade redirects. */
export type LinkDraft = {
  longUrl: string
  alias: string
  domain: string
  startsAt: string
  preStartUrl: string
  expiry: string
  maxClicks: string
  fallbackUrl: string
  blockBots: boolean
  privateStats: boolean
  tagIds: string[]
}

function draftOfLink(link: UrlListItem): LinkDraft {
  return {
    longUrl: link.long_url ?? "",
    alias: link.alias ?? "",
    domain: link.domain ?? "spoo.me",
    startsAt: link.starts_at
      ? toLocalInputValue(new Date(link.starts_at * 1000))
      : "",
    preStartUrl: link.pre_start_url ?? "",
    expiry: link.expire_after
      ? toLocalInputValue(new Date(link.expire_after * 1000))
      : "",
    maxClicks: link.max_clicks != null ? String(link.max_clicks) : "",
    fallbackUrl: link.expired_redirect_url ?? "",
    blockBots: Boolean(link.block_bots),
    privateStats: Boolean(link.private_stats),
    tagIds: (link.tags ?? []).map((t) => t.id),
  }
}

function ClearButton({
  label,
  onClick,
}: {
  label: string
  onClick: () => void
}) {
  return (
    <button
      type="button"
      aria-label={label}
      onClick={onClick}
      className="absolute top-1/2 right-2.5 -translate-y-1/2 cursor-pointer text-muted-foreground/60 transition-colors duration-150 hover:text-foreground"
    >
      <X className="size-3.5" />
    </button>
  )
}

function Field({
  label,
  hint,
  labelHint,
  error,
  children,
}: {
  label: string
  hint?: string
  labelHint?: React.ReactNode
  error?: string | null
  children: React.ReactNode
}) {
  return (
    <div className="space-y-1.5">
      <span className="flex min-h-5 items-center gap-1.5">
        <Label className="font-medium text-foreground text-sm">{label}</Label>
        {labelHint}
      </span>
      {children}
      {error ? (
        <p className="text-[13px] text-destructive">{error}</p>
      ) : (
        hint && <p className="text-[13px] text-muted-foreground/70">{hint}</p>
      )}
    </div>
  )
}

export function LinkSettingsForm({
  link,
  domains = ["spoo.me"],
  onSaved,
  layout = "sheet",
  onBodyScroll,
}: {
  link: UrlListItem
  domains?: string[]
  onSaved?: (next: UrlListItem) => void
  layout?: "sheet" | "wide"
  onBodyScroll?: (e: React.UIEvent<HTMLDivElement>) => void
}) {
  const router = useRouter()
  const queryClient = useQueryClient()

  const [init] = React.useState(
    () => takeLinkDraft(link.id) ?? draftOfLink(link)
  )
  const [longUrl, setLongUrl] = React.useState(init.longUrl)
  const [alias, setAlias] = React.useState(init.alias)
  const showMeta = useFeature("custom_meta_tags") !== "hidden"
  const showScheduling = useFeature("link_scheduling") !== "hidden"
  const showFallback = useFeature("expired_fallback") !== "hidden"
  const showGeo = useFeature("geo_targeting") !== "hidden"
  const showVariants = useFeature("ab_variants") !== "hidden"
  const showDomains = useFeature("custom_domains") === "enabled"
  const [domain, setDomain] = React.useState(init.domain)

  const [passwordMode, setPasswordMode] = React.useState<
    "keep" | "set" | "remove"
  >("keep")
  const [newPassword, setNewPassword] = React.useState("")
  const [passwordVisible, setPasswordVisible] = React.useState(false)

  const [startsAt, setStartsAt] = React.useState(init.startsAt)
  const [preStartUrl, setPreStartUrl] = React.useState(init.preStartUrl)
  const [expiry, setExpiry] = React.useState(init.expiry)
  const [maxClicks, setMaxClicks] = React.useState(init.maxClicks)
  const [fallbackUrl, setFallbackUrl] = React.useState(init.fallbackUrl)
  const [blockBots, setBlockBots] = React.useState(init.blockBots)
  const [privateStats, setPrivateStats] = React.useState(init.privateStats)
  const [tagIds, setTagIds] = React.useState(init.tagIds)

  const knownTags = useTags()
  const tagNameOf = (id: string) =>
    knownTags.data?.items.find((t) => t.id === id)?.name ??
    link.tags?.find((t) => t.id === id)?.name ??
    id

  const [debouncedUrl, setDebouncedUrl] = React.useState(normalizeUrl(longUrl))
  React.useEffect(() => {
    const t = setTimeout(() => setDebouncedUrl(normalizeUrl(longUrl)), 600)
    return () => clearTimeout(t)
  }, [longUrl])

  const aliasChanged = alias !== (link.alias ?? "")
  const defaultDomain = domains[0]
  const aliasVerdict = useAliasCheck({
    alias,
    domain: domain === defaultDomain ? undefined : domain,
    enabled: aliasChanged,
  })
  const acceptedEmoji = useAcceptedEmoji()
  const generateEmoji = useGenerateEmoji()
  const [serverAliasError, setServerAliasError] = React.useState<{
    alias: string
    domain: string
    message: string
  } | null>(null)
  const [serverUrlError, setServerUrlError] = React.useState<{
    url: string
    message: string
  } | null>(null)
  const [serverFallbackError, setServerFallbackError] = React.useState<{
    url: string
    message: string
  } | null>(null)
  const aliasServerMsg =
    serverAliasError &&
    serverAliasError.alias === alias &&
    serverAliasError.domain === domain
      ? serverAliasError.message
      : null

  const patch: UpdateUrlInput = {}
  if (normalizeUrl(longUrl) !== (link.long_url ?? ""))
    patch.long_url = normalizeUrl(longUrl)
  if (aliasChanged && alias) patch.alias = alias
  const wireDomain = domain === defaultDomain ? null : domain
  const linkWireDomain =
    !link.domain || link.domain === defaultDomain ? null : link.domain
  if (wireDomain !== linkWireDomain) patch.domain = wireDomain
  if (passwordMode === "set" && newPassword) patch.password = newPassword
  if (passwordMode === "remove") patch.password = null
  const linkStartLocal = link.starts_at
    ? toLocalInputValue(new Date(link.starts_at * 1000))
    : ""
  if (startsAt !== linkStartLocal)
    patch.starts_at = startsAt
      ? Math.floor(new Date(startsAt).getTime() / 1000)
      : null
  const preStartWire =
    startsAt && preStartUrl.trim() ? normalizeUrl(preStartUrl) : null
  if (preStartWire !== (link.pre_start_url ?? null))
    patch.pre_start_url = preStartWire
  const linkExpiryLocal = link.expire_after
    ? toLocalInputValue(new Date(link.expire_after * 1000))
    : ""
  if (expiry !== linkExpiryLocal)
    patch.expire_after = expiry
      ? Math.floor(new Date(expiry).getTime() / 1000)
      : null
  const maxClicksVal = maxClicks === "" ? null : Number(maxClicks)
  if (maxClicksVal !== (link.max_clicks ?? null))
    patch.max_clicks = maxClicksVal
  const capSet = CLICK_CAP_RE.test(maxClicks.trim())
  const maxClicksProblem =
    maxClicks.trim() !== "" && !capSet ? CLICK_CAP_PROBLEM : null
  const fallbackActive = (expiry !== "" || capSet) && fallbackUrl.trim() !== ""
  const fallbackVal = fallbackActive ? normalizeUrl(fallbackUrl) : null
  if (fallbackVal !== (link.expired_redirect_url ?? null))
    patch.expired_redirect_url = fallbackVal
  if (blockBots !== Boolean(link.block_bots)) patch.block_bots = blockBots
  if (privateStats !== Boolean(link.private_stats))
    patch.private_stats = privateStats
  const linkTagIds = (link.tags ?? []).map((t) => t.id)
  if (!sameTagIds(tagIds, linkTagIds))
    patch.tag_ids = tagIds.length ? tagIds : null

  const dirty = Object.keys(patch).length > 0

  const destProblem =
    patch.long_url === undefined
      ? null
      : longUrl.trim() === ""
        ? "Enter a destination URL."
        : ((debouncedUrl === normalizeUrl(longUrl)
            ? urlProblem(longUrl)
            : null) ??
          (serverUrlError && serverUrlError.url === normalizeUrl(longUrl)
            ? serverUrlError.message
            : null))

  const startDate = startsAt ? new Date(startsAt) : null
  const expiryDate = expiry ? new Date(expiry) : null
  const startPastProblem =
    patch.starts_at && patch.starts_at * 1000 <= Date.now()
      ? "Start time has already passed."
      : null
  const orderProblem =
    startDate && expiryDate && expiryDate <= startDate
      ? "Expiry must be after the start time."
      : null
  const preStartProblem =
    startsAt && preStartUrl.trim() ? urlProblem(preStartUrl) : null
  const fallbackProblem = fallbackActive
    ? (urlProblem(fallbackUrl) ??
      (serverFallbackError?.url === normalizeUrl(fallbackUrl)
        ? serverFallbackError.message
        : null))
    : null

  const save = useMutation({
    mutationFn: () => updateUrl(link.id, patch),
    onSuccess: (next) => {
      trackLinkUpdated(patch)
      queryClient.invalidateQueries({ queryKey: ["urls"] })
      queryClient.invalidateQueries({ queryKey: ["url"] })
      if (patch.tag_ids !== undefined)
        queryClient.invalidateQueries({ queryKey: ["tags"] })
      setPasswordMode("keep")
      setNewPassword("")
      toast.success("Link updated")
      onSaved?.(next)
    },
    onError: (err) => {
      if (err instanceof SpooApiError && err.field === "long_url") {
        setServerUrlError({
          url: normalizeUrl(longUrl),
          message:
            err.message === "URL is blocked"
              ? "That destination is blocked on spoo.me."
              : err.message,
        })
        return
      }
      if (err instanceof SpooApiError && err.field === "alias") {
        setServerAliasError({ alias, domain, message: err.message })
        return
      }
      if (err instanceof SpooApiError && err.field === "expired_redirect_url") {
        setServerFallbackError({
          url: normalizeUrl(fallbackUrl),
          message:
            err.message === "URL is blocked"
              ? "That fallback is blocked on spoo.me."
              : err.message,
        })
        return
      }
      toast.error(err instanceof Error ? err.message : "Couldn't save changes")
    },
  })

  const saveBlocker = (() => {
    if (!dirty || save.isPending) return null
    if (
      patch.long_url !== undefined &&
      (longUrl.trim() === "" ||
        urlProblem(longUrl) ||
        (serverUrlError && serverUrlError.url === normalizeUrl(longUrl)))
    )
      return "Fix the destination to save."
    if (aliasServerMsg) return "Fix the short link to save."
    if (aliasChanged && alias !== "") {
      if (aliasVerdict.state === "checking") return "Checking the alias…"
      if (aliasVerdict.state === "problem") return "Fix the short link to save."
    }
    if (startPastProblem) return startPastProblem
    if (preStartProblem) return "Fix the early-visitor URL to save."
    if (orderProblem) return orderProblem
    if (maxClicksProblem) return "Fix the click limit to save."
    if (fallbackProblem) return "Fix the fallback URL to save."
    return null
  })()

  const canSave = dirty && !save.isPending && saveBlocker === null

  const { blocked } = useProGate([
    ...(patch.starts_at || patch.pre_start_url
      ? (["link_scheduling"] as const)
      : []),
    ...(patch.expired_redirect_url ? (["expired_fallback"] as const) : []),
  ])
  const [upsellOpen, setUpsellOpen] = React.useState(false)
  const currentDraft = (): LinkDraft => ({
    longUrl,
    alias,
    domain,
    startsAt,
    preStartUrl,
    expiry,
    maxClicks,
    fallbackUrl,
    blockBots,
    privateStats,
    tagIds,
  })

  const discard = () => {
    const fresh = draftOfLink(link)
    setLongUrl(fresh.longUrl)
    setAlias(fresh.alias)
    setDomain(fresh.domain)
    setStartsAt(fresh.startsAt)
    setPreStartUrl(fresh.preStartUrl)
    setExpiry(fresh.expiry)
    setMaxClicks(fresh.maxClicks)
    setFallbackUrl(fresh.fallbackUrl)
    setBlockBots(fresh.blockBots)
    setPrivateStats(fresh.privateStats)
    setTagIds(fresh.tagIds)
    setPasswordMode("keep")
    setNewPassword("")
    setServerAliasError(null)
    setServerUrlError(null)
    setServerFallbackError(null)
  }

  // Only confirm changes that break existing URLs or remove access control.
  const needsConfirm =
    patch.alias !== undefined ||
    patch.domain !== undefined ||
    patch.long_url !== undefined ||
    patch.password === null

  const [confirmOpen, setConfirmOpen] = React.useState(false)
  const changes = describeChanges(link, patch, tagNameOf)

  const handleSave = () => {
    if (blocked.length) {
      setUpsellOpen(true)
      return
    }
    if (!canSave) return
    if (needsConfirm) setConfirmOpen(true)
    else save.mutate()
  }

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Enter" && (e.metaKey || e.ctrlKey) && dirty) {
      e.preventDefault()
      handleSave()
    }
  }

  const shortUrl = `https://${link.domain ?? "spoo.me"}/${link.alias}`

  const coreBand = (
    <section className="space-y-4">
      <Field label="Destination" error={destProblem}>
        <Input
          value={longUrl}
          onChange={(e) => setLongUrl(e.target.value)}
          spellCheck={false}
          className="font-mono text-xs"
        />
      </Field>

      <Field
        label="Short link"
        labelHint={
          <InfoHint label="What can be an alias">
            Aliases are letters and numbers, or 1-15 emoji. Only emoji that
            render in every browser&apos;s address bar are accepted, so flags
            and multi-person combos are out.
          </InfoHint>
        }
        error={
          aliasServerMsg ??
          (aliasChanged && alias !== "" && aliasVerdict.state === "problem"
            ? aliasVerdict.reason === "emoji_policy"
              ? emojiPolicyHint(alias, acceptedEmoji)
              : aliasVerdict.message
            : null)
        }
        hint={
          aliasVerdict.state === "available"
            ? `${domain}/${alias} is available.`
            : aliasChanged
              ? "Changing the alias breaks the old address."
              : undefined
        }
      >
        <div className="flex items-center gap-1.5">
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <button
                type="button"
                aria-label="Choose a domain"
                className="flex h-10 max-w-[200px] shrink-0 cursor-pointer items-center gap-2 rounded-lg border border-input bg-transparent px-3 font-medium font-mono text-[13px] text-foreground outline-none transition-colors duration-150 hover:bg-muted focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 aria-expanded:bg-muted dark:bg-input/30"
              >
                <Globe className="size-4 shrink-0 text-muted-foreground" />
                <span className="truncate">{domain}</span>
                <ChevronDown className="size-3.5 shrink-0 text-muted-foreground" />
              </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="start" className="min-w-56">
              {domains.map((d) => (
                <DropdownMenuItem key={d} onSelect={() => setDomain(d)}>
                  <span className="font-mono text-xs">{d}</span>
                  {d === domain && <Check className="ml-auto size-3.5" />}
                </DropdownMenuItem>
              ))}
              <DropdownMenuSeparator />
              <DropdownMenuItem
                onSelect={() => {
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

          <div className="flex h-10 min-w-[120px] flex-1 items-stretch rounded-lg border border-input bg-transparent transition-colors focus-within:border-ring focus-within:ring-3 focus-within:ring-ring/50 dark:bg-input/30 dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.03)]">
            <div className="relative min-w-0 flex-1">
              <Input
                value={alias}
                onChange={(e) => setAlias(e.target.value.replace(/\s+/g, ""))}
                spellCheck={false}
                className="h-full rounded-none border-0 pr-8 font-mono text-xs shadow-none focus-visible:border-0 focus-visible:ring-0 dark:bg-transparent dark:shadow-none"
              />
              <span className="absolute top-1/2 right-2.5 -translate-y-1/2">
                {aliasVerdict.state === "checking" && (
                  <LoaderCircle className="size-3.5 animate-spin text-muted-foreground" />
                )}
                {aliasVerdict.state === "available" && (
                  <Check className="size-3.5 text-live" />
                )}
                {(aliasVerdict.state === "problem" || aliasServerMsg) && (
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
                  trackUiAction("alias_suggested", "words")
                  setAlias(suggestAlias())
                }}
              >
                Suggest words
              </DropdownMenuItem>
              <DropdownMenuItem
                onSelect={() => {
                  trackUiAction("alias_suggested", "emoji")
                  setAlias(suggestEmojiAlias(3, generateEmoji ?? undefined))
                }}
              >
                Suggest emoji
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
          <EmojiPicker
            remaining={15 - countGraphemes(alias)}
            onPick={(emoji) => setAlias((a) => a.replace(/\s+/g, "") + emoji)}
          />
        </div>
      </Field>

      <Field label="Tags">
        <TagPicker selected={tagIds} onChange={setTagIds} />
      </Field>

      <Field label="Password">
        {link.password_set && passwordMode === "keep" ? (
          <div className="flex items-center gap-1.5">
            {link.password ? (
              <PasswordInput
                value={link.password}
                visible={passwordVisible}
                onVisibleChange={setPasswordVisible}
                readOnly
                className="[&_input]:bg-muted/30"
              />
            ) : (
              <span className="flex h-10 flex-1 items-center gap-2 rounded-lg border border-border/60 bg-muted/30 px-3 text-[13px] text-muted-foreground">
                <KeyRound className="size-3.5" strokeWidth={1.75} />
                Password is set
              </span>
            )}
            <Button
              type="button"
              variant="outline"
              onClick={() => {
                setPasswordMode("set")
                setPasswordVisible(false)
              }}
            >
              Replace
            </Button>
            <Button
              type="button"
              variant="ghost"
              className="text-destructive hover:text-destructive"
              onClick={() => setPasswordMode("remove")}
            >
              Remove
            </Button>
          </div>
        ) : passwordMode === "remove" ? (
          <div className="flex h-10 items-center justify-between gap-2 rounded-lg border border-destructive/30 bg-destructive/5 px-3">
            <span className="text-[13px] text-destructive">
              Password will be removed on save.
            </span>
            <Button
              type="button"
              variant="ghost"
              onClick={() => setPasswordMode("keep")}
            >
              Undo
            </Button>
          </div>
        ) : (
          <div className="flex items-center gap-1.5">
            <PasswordInput
              value={newPassword}
              onChange={(v) => {
                setNewPassword(v)
                if (v) setPasswordMode("set")
                else if (!link.password_set) setPasswordMode("keep")
              }}
              visible={passwordVisible}
              onVisibleChange={setPasswordVisible}
              placeholder={link.password_set ? "New password" : "None"}
            />
            <Button
              type="button"
              variant="outline"
              className="shrink-0"
              onClick={() => {
                setPasswordMode("set")
                setNewPassword(suggestPassword())
                setPasswordVisible(true)
              }}
            >
              <Dices data-icon="inline-start" />
              Suggest
            </Button>
            {(newPassword || link.password_set) && (
              <Button
                type="button"
                variant="ghost"
                size="icon-sm"
                aria-label="Cancel password change"
                onClick={() => {
                  setPasswordMode("keep")
                  setNewPassword("")
                }}
              >
                <X />
              </Button>
            )}
          </div>
        )}
      </Field>

      <div className="grid grid-cols-1 divide-y divide-border/60 rounded-lg border border-border/60 sm:grid-cols-2 sm:divide-x sm:divide-y-0">
        <label className="flex cursor-pointer items-center justify-between gap-3 px-3.5 py-3">
          <span className="min-w-0 flex-1">
            <span className="block font-medium text-foreground text-sm">
              Block bots
            </span>
            <span className="block text-[13px] text-muted-foreground">
              Preview page for crawlers
            </span>
          </span>
          <Switch
            className="shrink-0"
            checked={blockBots}
            onCheckedChange={setBlockBots}
          />
        </label>
        <label className="flex cursor-pointer items-center justify-between gap-3 px-3.5 py-3">
          <span className="min-w-0 flex-1">
            <span className="block font-medium text-foreground text-sm">
              Private stats
            </span>
            <span className="block text-[13px] text-muted-foreground">
              Hide public stats page
            </span>
          </span>
          <Switch
            className="shrink-0"
            checked={privateStats}
            onCheckedChange={setPrivateStats}
          />
        </label>
      </div>
    </section>
  )

  const scheduleBand = (
    <section className="space-y-4">
      <h3 className="font-medium text-[15px] text-foreground">
        Schedule &amp; limits
      </h3>

      {showScheduling && (
        <Velvet feature="link_scheduling">
          <div className="space-y-3">
            <Field
              label="Starts"
              labelHint={<FeatureMark feature="link_scheduling" />}
              error={startPastProblem}
            >
              <div className="relative">
                <DateTimeField
                  value={startsAt}
                  onChange={setStartsAt}
                  placeholder="Now"
                  defaultTime="09:00"
                  maxDate={expiryDate ?? undefined}
                  className={cn("w-full", startsAt && "pr-8")}
                />
                {startsAt && (
                  <ClearButton
                    label="Clear start time"
                    onClick={() => {
                      setStartsAt("")
                      setPreStartUrl("")
                    }}
                  />
                )}
              </div>
            </Field>

            {startsAt && (
              <Field label="Before it starts" error={preStartProblem}>
                <div className="relative">
                  <UrlInput
                    value={preStartUrl}
                    onChange={(e) => setPreStartUrl(e.target.value)}
                    placeholder="Blank shows a waiting page"
                    className={preStartUrl ? "[&_input]:pr-8" : undefined}
                  />
                  {preStartUrl && (
                    <ClearButton
                      label="Clear early-visitor URL"
                      onClick={() => setPreStartUrl("")}
                    />
                  )}
                </div>
              </Field>
            )}
          </div>
        </Velvet>
      )}

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <Field label="Expires" error={orderProblem}>
          <div className="relative">
            <DateTimeField
              value={expiry}
              onChange={setExpiry}
              placeholder="Never"
              minDate={startDate ?? undefined}
              className={cn("w-full", expiry && "pr-8")}
            />
            {expiry && (
              <ClearButton label="Clear expiry" onClick={() => setExpiry("")} />
            )}
          </div>
        </Field>

        <Field label="Max clicks" error={maxClicksProblem}>
          <div className="relative">
            <Input
              type="number"
              min={1}
              step={1}
              value={maxClicks}
              onChange={(e) => setMaxClicks(e.target.value)}
              placeholder="Unlimited"
              className={cn(
                "font-mono text-xs [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none",
                maxClicks && "pr-8"
              )}
            />
            {maxClicks && (
              <ClearButton
                label="Clear click limit"
                onClick={() => setMaxClicks("")}
              />
            )}
          </div>
        </Field>
      </div>

      {showFallback && (expiry !== "" || maxClicks !== "") && (
        <Velvet feature="expired_fallback">
          <Field
            label="After it ends"
            labelHint={<FeatureMark feature="expired_fallback" />}
            error={fallbackProblem}
          >
            <div className="relative">
              <UrlInput
                value={fallbackUrl}
                onChange={(e) => setFallbackUrl(e.target.value)}
                placeholder="Blank shows an ended page"
                className={fallbackUrl ? "[&_input]:pr-8" : undefined}
              />
              {fallbackUrl && (
                <ClearButton
                  label="Clear fallback URL"
                  onClick={() => setFallbackUrl("")}
                />
              )}
            </div>
          </Field>
        </Velvet>
      )}
    </section>
  )

  const geoBand = showGeo ? (
    <Velvet feature="geo_targeting">
      <section>
        <GeoTargetingSection link={link} onSaved={onSaved} />
      </section>
    </Velvet>
  ) : null

  const abBand = showVariants ? (
    <Velvet feature="ab_variants">
      <section>
        <AbTestingSection link={link} onSaved={onSaved} />
      </section>
    </Velvet>
  ) : null

  const qrBand = (
    <section>
      <QrSummaryCard
        shortUrl={shortUrl}
        alias={link.alias ?? "link"}
        link={link}
      />
    </section>
  )

  const metaBand = showMeta ? (
    <Velvet feature="custom_meta_tags">
      <section>
        <MetaPreviewSection
          link={link}
          domain={domain}
          alias={alias}
          longUrl={longUrl}
          onSaved={onSaved}
        />
      </section>
    </Velvet>
  ) : null

  const saveControls = (
    <>
      <span
        className={cn(
          "mr-auto truncate text-[13px]",
          saveBlocker ? "text-destructive" : "text-muted-foreground"
        )}
      >
        {save.isPending
          ? "Saving…"
          : (saveBlocker ??
            (changes.length === 1
              ? "1 unsaved change"
              : `${changes.length} unsaved changes`))}
      </span>
      <Button
        type="button"
        variant="ghost"
        disabled={save.isPending}
        onClick={discard}
      >
        Discard
      </Button>
      {blocked.length ? (
        <Button onClick={handleSave} className={PRO_BUTTON}>
          <Crown data-icon="inline-start" />
          Save with Pro
        </Button>
      ) : (
        <Button disabled={!canSave} onClick={handleSave}>
          Save changes
          <Kbd className="ml-1 border-primary-foreground/25 bg-primary-foreground/10 text-primary-foreground/80">
            <CornerDownLeft className="size-2.5" />
          </Kbd>
        </Button>
      )}
    </>
  )

  const dialogs = (
    <>
      <UpsellDialog
        trigger={{ kind: "features", features: blocked }}
        open={upsellOpen}
        onOpenChange={setUpsellOpen}
        onBeforeCheckout={() =>
          stashDraft({ kind: "link", id: link.id, draft: currentDraft() })
        }
      />

      <AlertDialog open={confirmOpen} onOpenChange={setConfirmOpen}>
        <AlertDialogContent className="data-[size=default]:sm:max-w-[27rem]">
          <AlertDialogHeader>
            <AlertDialogTitle>Save changes?</AlertDialogTitle>
            <AlertDialogDescription>
              {changes.length === 1
                ? "One setting changes"
                : `${changes.length} settings change`}{" "}
              on {(link.domain ?? "spoo.me") + "/" + link.alias}.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <div className="min-w-0 divide-y divide-border/60 rounded-xl border border-border/60">
            {changes.map((c) => (
              <div
                key={c.field}
                className="flex items-center justify-between gap-4 px-3.5 py-2.5"
              >
                <span className="label-mono shrink-0 text-muted-foreground">
                  {c.field}
                </span>
                <span className="flex min-w-0 items-center gap-1.5 font-mono text-xs">
                  <span className="truncate text-muted-foreground/60">
                    {c.from}
                  </span>
                  <span className="shrink-0 text-muted-foreground/40">→</span>
                  <span className="truncate text-foreground">{c.to}</span>
                </span>
              </div>
            ))}
          </div>
          {patch.alias !== undefined && (
            <p className="flex items-center gap-1.5 text-[13px] text-destructive">
              <CircleAlert className="size-3.5 shrink-0" strokeWidth={1.75} />
              The old address /{link.alias} stops working.
            </p>
          )}
          <AlertDialogFooter>
            <AlertDialogCancel>Keep editing</AlertDialogCancel>
            <AlertDialogAction
              disabled={save.isPending}
              onClick={() => save.mutate()}
            >
              Save changes
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  )

  if (layout === "sheet") {
    return (
      <div
        onKeyDown={onKeyDown}
        className="flex min-h-0 flex-1 flex-col overflow-hidden"
      >
        <div onScroll={onBodyScroll} className="min-h-0 flex-1 overflow-y-auto">
          <div className="space-y-8 px-6 py-6">
            {coreBand}
            {scheduleBand}
            {geoBand}
            {abBand}
            {qrBand}
            {metaBand}
          </div>
        </div>

        <div className="flex shrink-0 items-center justify-between gap-2 border-border/60 border-t bg-background px-6 py-3">
          {dirty ? (
            saveControls
          ) : (
            <Link
              href={linkDetailPath(link)}
              className="inline-flex items-center gap-1.5 font-medium text-[13px] text-muted-foreground transition-colors duration-150 hover:text-foreground"
            >
              Open full page for analytics
              <ArrowUpRight className="size-3.5" />
            </Link>
          )}
        </div>

        {dialogs}
      </div>
    )
  }

  return (
    <div onKeyDown={onKeyDown} className="space-y-6">
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2 lg:items-start">
        <div className="space-y-8 rounded-xl border border-border/60 bg-card p-6">
          {coreBand}
          {scheduleBand}
        </div>
        <div className="space-y-8 rounded-xl border border-border/60 bg-card p-6">
          {qrBand}
          {geoBand}
          {abBand}
          {metaBand}
        </div>
      </div>

      {dirty && (
        <div className="sticky bottom-4 z-20 flex items-center gap-2 rounded-xl border border-border/70 bg-popover/95 px-4 py-3 shadow-[0_8px_28px_-8px_rgb(0_0_0/0.4)] backdrop-blur-sm">
          {saveControls}
        </div>
      )}

      {dialogs}
    </div>
  )
}
