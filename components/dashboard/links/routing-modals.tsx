"use client"

import * as React from "react"
import { useMutation, useQueryClient } from "@tanstack/react-query"
import { Crown, Pencil, Plus } from "lucide-react"
import { toast } from "sonner"

import { updateUrl, type UrlListItem } from "@/lib/api"
import { displayUrl, domainOf } from "@/lib/format"
import { cn } from "@/lib/utils"
import { useFeature } from "@/hooks/use-entitlements"
import { DimensionIcon, dimensionLabel } from "@/components/dashboard/dim-icon"
import { InfoHint } from "@/components/dashboard/info-hint"
import { FeatureMark, PRO_BUTTON } from "@/components/plan/pro-mark"
import { UpsellDialog } from "@/components/plan/upsell-dialog"
import {
  completeGeoRules,
  completeVariants,
  geoDraftsOf,
  geoRulesProblem,
  GeoRulesEditor,
  sameGeoRules,
  VariantsEditor,
  variantsProblem,
  variantTotal,
  type GeoRuleDraft,
  type VariantDraft,
} from "@/components/dashboard/links/link-feature-editors"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip"

const PREVIEW_LIMIT = 3

/* ----------------------------------------------------------- geo targeting */

export function GeoTargetingSection({
  link,
  onSaved,
}: {
  link: UrlListItem
  onSaved?: (next: UrlListItem) => void
}) {
  const [open, setOpen] = React.useState(false)
  const entries = React.useMemo(
    () => Object.entries(link.geo_rules ?? {}),
    [link.geo_rules]
  )
  const overflow = entries.length > PREVIEW_LIMIT
  const visible = overflow ? entries.slice(0, PREVIEW_LIMIT + 1) : entries
  const actionLabel = entries.length > 0 ? "Edit geo rules" : "Add geo rules"

  return (
    <div className="space-y-3.5">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex items-center gap-1.5">
            <h3 className="font-medium text-[15px] text-foreground">
              Geo targeting
            </h3>
            <InfoHint label="How geo targeting works">
              Matches the visitor&apos;s country at redirect time. One rule per
              country, up to 50; everyone else follows the main destination.
            </InfoHint>
            <FeatureMark feature="geo_targeting" />
          </div>
          <p className="mt-0.5 text-[13px] text-muted-foreground">
            {entries.length === 0
              ? "Send visitors to a different URL by country."
              : entries.length === 1
                ? "1 country rule active."
                : `${entries.length} country rules active.`}
          </p>
        </div>

        <Tooltip>
          <TooltipTrigger asChild>
            <Button
              type="button"
              variant="outline"
              size="icon"
              className="shrink-0"
              aria-label={actionLabel}
              onClick={() => setOpen(true)}
            >
              {entries.length > 0 ? <Pencil /> : <Plus />}
            </Button>
          </TooltipTrigger>
          <TooltipContent>{actionLabel}</TooltipContent>
        </Tooltip>
      </div>

      {entries.length > 0 && (
        <div>
          <div
            className={cn(
              "space-y-2",
              overflow &&
                "[mask-image:linear-gradient(to_bottom,black_50%,transparent)]"
            )}
          >
            {visible.map(([country, url]) => (
              <div
                key={country}
                className="flex items-center justify-between gap-4 py-1 text-[13px]"
              >
                <span className="flex shrink-0 items-center gap-2 text-foreground">
                  <DimensionIcon
                    dimension="country"
                    value={country}
                    className="size-4 shrink-0"
                  />
                  <span>{dimensionLabel("country", country)}</span>
                </span>
                <span className="min-w-0 truncate text-right text-muted-foreground">
                  {displayUrl(url)}
                </span>
              </div>
            ))}
          </div>
          {overflow && (
            <button
              type="button"
              onClick={() => setOpen(true)}
              className="mt-1 inline-flex cursor-pointer items-center text-[13px] text-muted-foreground underline underline-offset-4 transition-colors duration-150 hover:text-foreground"
            >
              View all {entries.length} rules
            </button>
          )}
        </div>
      )}

      {open && (
        <GeoRulesModal
          open={open}
          onOpenChange={setOpen}
          link={link}
          onSaved={onSaved}
        />
      )}
    </div>
  )
}

function GeoRulesModal({
  open,
  onOpenChange,
  link,
  onSaved,
}: {
  open: boolean
  onOpenChange: (v: boolean) => void
  link: UrlListItem
  onSaved?: (next: UrlListItem) => void
}) {
  const queryClient = useQueryClient()
  const locked = useFeature("geo_targeting") === "locked"
  const [rules, setRules] = React.useState<GeoRuleDraft[]>(() => {
    const existing = geoDraftsOf(link.geo_rules)
    return existing.length > 0 ? existing : [{ country: "", url: "" }]
  })
  const [upsellOpen, setUpsellOpen] = React.useState(false)

  const payload = completeGeoRules(rules)
  const hasRules = Object.keys(payload).length > 0
  const dirty = !sameGeoRules(payload, link.geo_rules)
  const problem = geoRulesProblem(rules)
  const blockedByPlan = locked && hasRules
  const hasAnyRow = rules.some((r) => r.country !== "" || r.url.trim() !== "")

  const save = useMutation({
    mutationFn: () =>
      updateUrl(link.id, { geo_rules: hasRules ? payload : null }),
    onSuccess: (next) => {
      queryClient.invalidateQueries({ queryKey: ["urls"] })
      queryClient.invalidateQueries({ queryKey: ["url"] })
      toast.success("Geo targeting updated")
      onSaved?.(next)
      onOpenChange(false)
    },
    onError: (err) =>
      toast.error(
        err instanceof Error ? err.message : "Couldn't save geo targeting"
      ),
  })

  const canSave = dirty && !problem && !save.isPending

  return (
    <>
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent className="gap-5 p-6 sm:max-w-[640px]">
          <DialogHeader>
            <div className="flex items-center gap-1.5">
              <DialogTitle>Geo targeting</DialogTitle>
              <InfoHint label="How geo targeting works">
                Matches the visitor&apos;s country at redirect time. One rule
                per country, up to 50; everyone else follows the main
                destination.
              </InfoHint>
              <FeatureMark feature="geo_targeting" />
            </div>
            <DialogDescription>
              Matches the visitor&apos;s country at redirect time. One rule per
              country, up to 50; everyone else follows the destination.
            </DialogDescription>
          </DialogHeader>

          <GeoRulesEditor
            rules={rules}
            onChange={setRules}
            hideHeader
            scrollRows
          />

          <div className="flex items-center justify-between gap-3 pt-1">
            <div className="flex min-w-0 items-center gap-2">
              {(hasAnyRow || Object.keys(link.geo_rules ?? {}).length > 0) && (
                <Button
                  type="button"
                  variant="ghost"
                  onClick={() => setRules([])}
                >
                  Clear all
                </Button>
              )}
            </div>
            <div className="flex shrink-0 items-center gap-2">
              {blockedByPlan ? (
                <Button
                  type="button"
                  onClick={() => setUpsellOpen(true)}
                  className={PRO_BUTTON}
                >
                  <Crown data-icon="inline-start" />
                  Save with Pro
                </Button>
              ) : (
                <Button
                  type="button"
                  disabled={!canSave}
                  onClick={() => save.mutate()}
                >
                  {save.isPending ? "Saving…" : "Save rules"}
                </Button>
              )}
            </div>
          </div>
        </DialogContent>
      </Dialog>

      <UpsellDialog
        trigger={{ kind: "features", features: ["geo_targeting"] }}
        open={upsellOpen}
        onOpenChange={setUpsellOpen}
      />
    </>
  )
}

/* ------------------------------------------------------------- A/B testing */

export function AbTestingSection({
  link,
  onSaved,
}: {
  link: UrlListItem
  onSaved?: (next: UrlListItem) => void
}) {
  const [open, setOpen] = React.useState(false)
  const variants = link.ab_variants ?? []
  const total = variants.reduce((sum, v) => sum + v.weight, 0)
  const overflow = variants.length > PREVIEW_LIMIT
  const visible = overflow ? variants.slice(0, PREVIEW_LIMIT + 1) : variants
  const actionLabel =
    variants.length > 0 ? "Edit A/B variants" : "Add A/B variants"

  return (
    <div className="space-y-3.5">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex items-center gap-1.5">
            <h3 className="font-medium text-[15px] text-foreground">
              A/B testing
            </h3>
            <InfoHint label="How A/B testing works">
              Split clicks by percentage weight across alternate URLs. The main
              destination keeps any remaining percentage.
            </InfoHint>
            <FeatureMark feature="ab_variants" />
          </div>
          <p className="mt-0.5 text-[13px] text-muted-foreground">
            {variants.length === 0
              ? "Split traffic by weight across multiple destinations."
              : variants.length === 1
                ? `1 variant taking ${total}% of traffic.`
                : `${variants.length} variants taking ${total}% of traffic.`}
          </p>
        </div>

        <Tooltip>
          <TooltipTrigger asChild>
            <Button
              type="button"
              variant="outline"
              size="icon"
              className="shrink-0"
              aria-label={actionLabel}
              onClick={() => setOpen(true)}
            >
              {variants.length > 0 ? <Pencil /> : <Plus />}
            </Button>
          </TooltipTrigger>
          <TooltipContent>{actionLabel}</TooltipContent>
        </Tooltip>
      </div>

      {variants.length > 0 && (
        <div>
          <div
            className={cn(
              "space-y-2",
              overflow &&
                "[mask-image:linear-gradient(to_bottom,black_50%,transparent)]"
            )}
          >
            {visible.map((v, i) => (
              <div
                key={`${v.url}-${i}`}
                className="flex items-center justify-between gap-4 py-1 text-[13px]"
              >
                <span className="flex min-w-0 items-center gap-2 text-foreground">
                  <DimensionIcon
                    dimension="variant"
                    value={domainOf(v.url)}
                    className="size-4 shrink-0"
                  />
                  <span className="truncate">{displayUrl(v.url)}</span>
                </span>
                <span className="shrink-0 font-mono text-muted-foreground tabular-nums">
                  {v.weight}%
                </span>
              </div>
            ))}
            {!overflow && total < 100 && (
              <div className="flex items-center justify-between gap-4 py-1 text-[13px]">
                <span className="flex min-w-0 items-center gap-2 text-muted-foreground">
                  <DimensionIcon
                    dimension="variant"
                    value={link.long_url ? domainOf(link.long_url) : ""}
                    className="size-4 shrink-0"
                  />
                  <span className="truncate">
                    {link.long_url ? displayUrl(link.long_url) : "Destination"}
                  </span>
                  <span className="shrink-0 text-muted-foreground/60">
                    default
                  </span>
                </span>
                <span className="shrink-0 font-mono text-muted-foreground tabular-nums">
                  {100 - total}%
                </span>
              </div>
            )}
          </div>
          {overflow && (
            <button
              type="button"
              onClick={() => setOpen(true)}
              className="mt-1 inline-flex cursor-pointer items-center text-[13px] text-muted-foreground underline underline-offset-4 transition-colors duration-150 hover:text-foreground"
            >
              View all {variants.length} variants
            </button>
          )}
        </div>
      )}

      {open && (
        <VariantsModal
          open={open}
          onOpenChange={setOpen}
          link={link}
          onSaved={onSaved}
        />
      )}
    </div>
  )
}

function VariantsModal({
  open,
  onOpenChange,
  link,
  onSaved,
}: {
  open: boolean
  onOpenChange: (v: boolean) => void
  link: UrlListItem
  onSaved?: (next: UrlListItem) => void
}) {
  const queryClient = useQueryClient()
  const locked = useFeature("ab_variants") === "locked"
  const [variants, setVariants] = React.useState<VariantDraft[]>(() => {
    const existing = (link.ab_variants ?? []).map((v) => ({
      url: v.url,
      weight: String(v.weight),
    }))
    return existing.length > 0 ? existing : [{ url: "", weight: "50" }]
  })
  const [upsellOpen, setUpsellOpen] = React.useState(false)

  const payload = completeVariants(variants)
  const problem = variantsProblem(variants)
  const hasVariants = payload.length > 0
  const dirty =
    JSON.stringify(payload) !== JSON.stringify(link.ab_variants ?? [])
  const overLimit = variantTotal(variants) > 100
  const blockedByPlan = locked && hasVariants
  const hasAnyRow = variants.some((v) => v.url.trim() !== "")

  const save = useMutation({
    mutationFn: () =>
      updateUrl(link.id, { ab_variants: hasVariants ? payload : null }),
    onSuccess: (next) => {
      queryClient.invalidateQueries({ queryKey: ["urls"] })
      queryClient.invalidateQueries({ queryKey: ["url"] })
      toast.success("A/B testing updated")
      onSaved?.(next)
      onOpenChange(false)
    },
    onError: (err) =>
      toast.error(
        err instanceof Error ? err.message : "Couldn't save A/B testing"
      ),
  })

  const canSave = dirty && !overLimit && !problem && !save.isPending

  return (
    <>
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent className="gap-5 p-6 sm:max-w-[640px]">
          <DialogHeader>
            <div className="flex items-center gap-1.5">
              <DialogTitle>A/B testing</DialogTitle>
              <InfoHint label="How A/B testing works">
                Split clicks by percentage weight across alternate URLs. The
                main destination keeps any remaining percentage.
              </InfoHint>
              <FeatureMark feature="ab_variants" />
            </div>
            <DialogDescription>
              Each weight is the percentage of visitors sent to that variant.
              The destination keeps whatever the weights leave over.
            </DialogDescription>
          </DialogHeader>

          <VariantsEditor
            variants={variants}
            onChange={setVariants}
            hideHeader
            scrollRows
          />

          {problem && <p className="text-[13px] text-destructive">{problem}</p>}

          <div className="flex items-center justify-between gap-3 pt-1">
            <div className="flex min-w-0 items-center gap-2">
              {(hasAnyRow || (link.ab_variants?.length ?? 0) > 0) && (
                <Button
                  type="button"
                  variant="ghost"
                  onClick={() => setVariants([])}
                >
                  Clear all
                </Button>
              )}
            </div>
            <div className="flex shrink-0 items-center gap-2">
              {blockedByPlan ? (
                <Button
                  type="button"
                  onClick={() => setUpsellOpen(true)}
                  className={PRO_BUTTON}
                >
                  <Crown data-icon="inline-start" />
                  Save with Pro
                </Button>
              ) : (
                <Button
                  type="button"
                  disabled={!canSave}
                  onClick={() => save.mutate()}
                >
                  {save.isPending ? "Saving…" : "Save variants"}
                </Button>
              )}
            </div>
          </div>
        </DialogContent>
      </Dialog>

      <UpsellDialog
        trigger={{ kind: "features", features: ["ab_variants"] }}
        open={upsellOpen}
        onOpenChange={setUpsellOpen}
      />
    </>
  )
}
