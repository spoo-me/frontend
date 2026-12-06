"use client"

import * as React from "react"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { Crown, Pencil, RotateCcw } from "lucide-react"
import {
  FaDiscord,
  FaLinkedinIn,
  FaSlack,
  FaWhatsapp,
  FaXTwitter,
} from "react-icons/fa6"
import { toast } from "sonner"

import { fetchUrlMetadata, updateUrl, type UrlListItem } from "@/lib/api"
import { normalizeUrl, urlProblem } from "@/lib/validation"
import { useFeature } from "@/hooks/use-entitlements"
import {
  type MetaPlatform,
  MetaPreview,
} from "@/components/shared/meta-preview"
import { FeatureMark, PRO_BUTTON } from "@/components/plan/pro-mark"
import { UpsellDialog } from "@/components/plan/upsell-dialog"
import { InfoHint } from "@/components/dashboard/info-hint"
import { Segmented } from "@/components/dashboard/segmented"
import {
  metaColorValid,
  metaDraftOf,
  metaFetchNotice,
  metaTagsOf,
  metaTagsProblem,
  MetaTagsEditor,
  prefillDraftOf,
  prefillHasData,
  sameMetaTags,
  type MetaDraft,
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

/**
 * Framed social preview section for the edit sidebar and link detail page.
 * Platform switcher + Pencil edit icon sit top-right; clicking edit opens
 * MetaTagsModal with side-by-side fields and live preview.
 */
export function MetaPreviewSection({
  link,
  domain,
  alias,
  longUrl,
  onSaved,
}: {
  link: UrlListItem
  domain: string
  alias: string
  longUrl: string
  onSaved?: (next: UrlListItem) => void
}) {
  const metaState = useFeature("custom_meta_tags")
  const metaEnabled = metaState === "enabled"
  const [open, setOpen] = React.useState(false)
  const [platform, setPlatform] = React.useState<MetaPlatform>("x")

  const normalized = normalizeUrl(longUrl)
  const fetchUrl =
    normalized.startsWith("https://") && !urlProblem(normalized)
      ? normalized
      : null
  const isCustomized = Boolean(link.meta_tags)

  const destMeta = useQuery({
    queryKey: ["url-metadata", fetchUrl],
    queryFn: () => fetchUrlMetadata(fetchUrl!),
    enabled: metaEnabled && !isCustomized && Boolean(fetchUrl),
    staleTime: 10 * 60_000,
    retry: false,
    refetchOnWindowFocus: false,
  })

  const previewDraft = isCustomized
    ? metaDraftOf(link.meta_tags)
    : prefillDraftOf(destMeta.data)
  const mirroring =
    !isCustomized && destMeta.isSuccess && prefillHasData(destMeta.data)

  return (
    <div className="space-y-4">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex items-center gap-1.5">
            <h3 className="font-medium text-[15px] text-foreground">
              Social preview
            </h3>
            <InfoHint label="About social preview">
              Control the Open Graph title, description, and image shown when
              this link is shared on social apps.
            </InfoHint>
            <FeatureMark feature="custom_meta_tags" />
          </div>
          <p className="mt-0.5 text-[13px] text-muted-foreground">
            {isCustomized
              ? "Using custom Open Graph tags."
              : mirroring
                ? "Fetched live from the destination."
                : "Shown when this link is shared."}
          </p>
        </div>

        <div className="flex shrink-0 items-center gap-2">
          <Segmented
            size="md"
            value={platform}
            onChange={setPlatform}
            options={[
              { value: "x", icon: FaXTwitter, ariaLabel: "X" },
              { value: "whatsapp", icon: FaWhatsapp, ariaLabel: "WhatsApp" },
              { value: "discord", icon: FaDiscord, ariaLabel: "Discord" },
              { value: "slack", icon: FaSlack, ariaLabel: "Slack" },
              { value: "linkedin", icon: FaLinkedinIn, ariaLabel: "LinkedIn" },
            ]}
          />
          <Tooltip>
            <TooltipTrigger asChild>
              <Button
                type="button"
                variant="outline"
                size="icon"
                aria-label="Edit social preview"
                onClick={() => setOpen(true)}
              >
                <Pencil />
              </Button>
            </TooltipTrigger>
            <TooltipContent>Edit social preview</TooltipContent>
          </Tooltip>
        </div>
      </div>

      <MetaPreview
        platform={platform}
        title={previewDraft.title}
        description={previewDraft.description}
        image={previewDraft.image}
        domain={domain}
        alias={alias}
        color={
          metaColorValid(previewDraft.color) ? previewDraft.color : undefined
        }
      />

      {open && (
        <MetaTagsModal
          open={open}
          onOpenChange={setOpen}
          link={link}
          domain={domain}
          alias={alias}
          fetchUrl={fetchUrl}
          onSaved={onSaved}
        />
      )}
    </div>
  )
}

function MetaTagsModal({
  open,
  onOpenChange,
  link,
  domain,
  alias,
  fetchUrl,
  onSaved,
}: {
  open: boolean
  onOpenChange: (v: boolean) => void
  link: UrlListItem
  domain: string
  alias: string
  fetchUrl: string | null
  onSaved?: (next: UrlListItem) => void
}) {
  const queryClient = useQueryClient()
  const metaState = useFeature("custom_meta_tags")
  const metaEnabled = metaState === "enabled"
  const locked = metaState === "locked"

  const [meta, setMeta] = React.useState<MetaDraft>(() =>
    metaDraftOf(link.meta_tags)
  )
  const [customized, setCustomized] = React.useState(() =>
    Boolean(link.meta_tags)
  )
  const [upsellOpen, setUpsellOpen] = React.useState(false)

  const destMeta = useQuery({
    queryKey: ["url-metadata", fetchUrl],
    queryFn: () => fetchUrlMetadata(fetchUrl!),
    enabled: metaEnabled && !customized && Boolean(fetchUrl),
    staleTime: 10 * 60_000,
    retry: false,
    refetchOnWindowFocus: false,
  })

  const displayed = customized ? meta : prefillDraftOf(destMeta.data)
  const mirroring =
    !customized && destMeta.isSuccess && prefillHasData(destMeta.data)
  const source = prefillDraftOf(destMeta.data)
  const notice =
    !customized && destMeta.isError ? metaFetchNotice(destMeta.error) : null

  const payload = customized ? (metaTagsOf(meta) ?? null) : null
  const dirty = !sameMetaTags(payload, link.meta_tags)
  const problem = customized ? metaTagsProblem(meta) : null
  const blockedByPlan = locked && Boolean(payload)

  const save = useMutation({
    mutationFn: () => updateUrl(link.id, { meta_tags: payload }),
    onSuccess: (next) => {
      queryClient.invalidateQueries({ queryKey: ["urls"] })
      queryClient.invalidateQueries({ queryKey: ["url"] })
      toast.success("Social preview updated")
      onSaved?.(next)
      onOpenChange(false)
    },
    onError: (err) =>
      toast.error(
        err instanceof Error ? err.message : "Couldn't save the social preview"
      ),
  })

  const canSave = dirty && !problem && !save.isPending

  return (
    <>
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent className="gap-5 p-6 sm:max-w-[880px]">
          <DialogHeader>
            <div className="flex items-center gap-1.5">
              <DialogTitle>Social preview</DialogTitle>
              <InfoHint label="About social preview">
                Overrides the destination page&apos;s Open Graph card when
                shared on X, Slack, Discord, WhatsApp, and LinkedIn.
              </InfoHint>
              <FeatureMark feature="custom_meta_tags" />
            </div>
            <DialogDescription>
              {customized
                ? "Overrides the destination's card when this link is shared."
                : mirroring
                  ? "Fetched live from the destination."
                  : "Customize how this link appears on social platforms."}
            </DialogDescription>
          </DialogHeader>

          <div className="-m-1 max-h-[70vh] overflow-y-auto p-1">
            <MetaTagsEditor
              value={displayed}
              onChange={(v) => {
                setMeta(v)
                setCustomized(true)
              }}
              domain={domain}
              alias={alias}
              preview="side"
              loading={!customized && destMeta.isFetching}
              notice={notice}
              problem={problem}
              source={customized ? source : undefined}
            />
          </div>

          <div className="flex items-center justify-between gap-3 pt-1">
            <div className="flex min-w-0 items-center gap-2">
              {customized && (
                <Button
                  type="button"
                  variant="ghost"
                  onClick={() => setCustomized(false)}
                >
                  <RotateCcw data-icon="inline-start" />
                  Reset to destination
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
                  {save.isPending ? "Saving…" : "Save preview"}
                </Button>
              )}
            </div>
          </div>
        </DialogContent>
      </Dialog>

      <UpsellDialog
        trigger={{ kind: "features", features: ["custom_meta_tags"] }}
        open={upsellOpen}
        onOpenChange={setUpsellOpen}
      />
    </>
  )
}
