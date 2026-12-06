"use client"

import * as React from "react"
import { useQueryClient } from "@tanstack/react-query"
import {
  Check,
  ChevronDown,
  Copy,
  Crown,
  Download,
  Pencil,
  RotateCcw,
  Upload,
} from "lucide-react"
import { HexColorPicker } from "react-colorful"
import { toast } from "sonner"

import { type FeatureState, type UrlListItem, updateUrl } from "@/lib/api"
import { cn } from "@/lib/utils"
import { trackUiAction } from "@/lib/analytics"
import {
  DEFAULT_DESIGN,
  FG_PRESETS,
  QR_BG_COLOR,
  designFromStyle,
  effectiveQrDesign,
  getQrRenderProps,
  styleFromDesign,
} from "@/lib/qr/design"
import { qrSvgString } from "@/lib/qr/render"
import { darkenUntilScannable, qrScanProblem } from "@/lib/qr/contrast"
import {
  canCopyImage,
  copyQrPng,
  downloadQr,
  type QrExportFormat,
} from "@/lib/qr/download"
import type {
  DotStyle,
  MarkerBorderStyle,
  MarkerCenterStyle,
  QrDesign,
} from "@/lib/qr/types"
import { useFeature } from "@/hooks/use-entitlements"
import { useQrLogos } from "@/hooks/use-qr-logos"
import { SPOO_MARK_DATA_URI } from "@/lib/qr/logo"
import { FeatureMark } from "@/components/plan/pro-mark"
import { UpsellDialog } from "@/components/plan/upsell-dialog"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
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
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover"
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip"
import { InfoHint } from "@/components/dashboard/info-hint"
import { Segmented } from "@/components/dashboard/segmented"

const HEX_RE = /^#[0-9a-fA-F]{6}$/

export function isDefaultQrDesign(design: QrDesign): boolean {
  return (
    JSON.stringify(styleFromDesign(design)) ===
    JSON.stringify(styleFromDesign(DEFAULT_DESIGN))
  )
}

const DotSquareIcon = (p: React.SVGProps<SVGSVGElement>) => (
  <svg viewBox="0 0 16 16" fill="currentColor" {...p}>
    <rect x="2.5" y="2.5" width="5" height="5" />
    <rect x="8.5" y="8.5" width="5" height="5" />
    <rect x="8.5" y="2.5" width="5" height="5" opacity="0.35" />
  </svg>
)
const DotRoundedIcon = (p: React.SVGProps<SVGSVGElement>) => (
  <svg viewBox="0 0 16 16" fill="currentColor" {...p}>
    <rect x="2.5" y="2.5" width="5" height="5" rx="2" />
    <rect x="8.5" y="8.5" width="5" height="5" rx="2" />
    <rect x="8.5" y="2.5" width="5" height="5" rx="2" opacity="0.35" />
  </svg>
)
const DotBlobIcon = (p: React.SVGProps<SVGSVGElement>) => (
  <svg viewBox="0 0 16 16" fill="currentColor" {...p}>
    <path d="M5 2.5h6a2.5 2.5 0 0 1 0 5H5a2.5 2.5 0 0 1 0-5Z" />
    <rect x="8.5" y="8.5" width="5" height="5" rx="2.5" opacity="0.35" />
  </svg>
)
const MarkerSquareIcon = (p: React.SVGProps<SVGSVGElement>) => (
  <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" {...p}>
    <rect x="2.75" y="2.75" width="10.5" height="10.5" strokeWidth="1.5" />
  </svg>
)
const MarkerRoundedIcon = (p: React.SVGProps<SVGSVGElement>) => (
  <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" {...p}>
    <rect
      x="2.75"
      y="2.75"
      width="10.5"
      height="10.5"
      rx="3.5"
      strokeWidth="1.5"
    />
  </svg>
)
const MarkerCircleIcon = (p: React.SVGProps<SVGSVGElement>) => (
  <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" {...p}>
    <circle cx="8" cy="8" r="5.25" strokeWidth="1.5" />
  </svg>
)
const CenterSquareIcon = (p: React.SVGProps<SVGSVGElement>) => (
  <svg viewBox="0 0 16 16" fill="currentColor" {...p}>
    <rect x="5" y="5" width="6" height="6" />
  </svg>
)
const CenterCircleIcon = (p: React.SVGProps<SVGSVGElement>) => (
  <svg viewBox="0 0 16 16" fill="currentColor" {...p}>
    <circle cx="8" cy="8" r="3" />
  </svg>
)

/** Default look, uploaded logos, and plan gating applied to a QR design. */
export function useQrBase() {
  const logos = useQrLogos()
  const feature = useFeature("qr_custom_logo")
  const render = React.useCallback(
    (design: QrDesign) =>
      effectiveQrDesign(
        {
          ...design,
          logoSrc:
            design.logo === "custom"
              ? logos.logos.find((l) => l.url === design.logoUrl)?.src
              : undefined,
        },
        feature === "enabled"
      ),
    [logos.logos, feature]
  )
  return { feature, base: DEFAULT_DESIGN, render, logos }
}

type QrLogos = ReturnType<typeof useQrLogos>

export function QrPreview({
  shortUrl,
  design,
  size = 152,
  className,
}: {
  shortUrl: string
  design: QrDesign
  size?: number
  className?: string
}) {
  const svg = React.useMemo(
    () => qrSvgString(getQrRenderProps(shortUrl, design, { size, margin: 2 })),
    [shortUrl, design, size]
  )
  return (
    <div
      className={cn(
        "rounded-lg bg-white p-2 shadow-[0_1px_2px_rgb(0_0_0/0.06)] ring-1 ring-black/10",
        className
      )}
    >
      <div
        role="img"
        aria-label={`QR code for ${shortUrl}`}
        style={{ width: size, height: size }}
        className="[&_svg]:size-full"
        dangerouslySetInnerHTML={{ __html: svg }}
      />
    </div>
  )
}

export function QrExportActions({
  shortUrl,
  alias,
  design,
  disabled,
  primaryDownload = false,
  iconOnly = false,
  className,
}: {
  shortUrl: string
  alias: string
  design: QrDesign
  disabled?: boolean
  primaryDownload?: boolean
  iconOnly?: boolean
  className?: string
}) {
  const [copied, setCopied] = React.useState<"idle" | "copied" | "failed">(
    "idle"
  )
  const copyTimer = React.useRef<ReturnType<typeof setTimeout> | null>(null)
  React.useEffect(
    () => () => {
      if (copyTimer.current) clearTimeout(copyTimer.current)
    },
    []
  )

  const [canCopy, setCanCopy] = React.useState(false)
  React.useEffect(() => {
    setCanCopy(canCopyImage())
  }, [])

  const onDownload = (format: QrExportFormat) => {
    trackUiAction("qr_downloaded", format)
    void downloadQr(shortUrl, alias, design, format).catch(() =>
      toast.error("Couldn't download the QR code")
    )
  }

  const onCopy = () => {
    trackUiAction("qr_copied")
    copyQrPng(shortUrl, design)
      .then(() => setCopied("copied"))
      .catch(() => setCopied("failed"))
    if (copyTimer.current) clearTimeout(copyTimer.current)
    copyTimer.current = setTimeout(() => setCopied("idle"), 2000)
  }

  const copyLabel =
    copied === "copied"
      ? "Copied"
      : copied === "failed"
        ? "Failed"
        : "Copy image"

  return (
    <div className={cn("flex items-center gap-1.5", className)}>
      {canCopy &&
        (iconOnly ? (
          <Tooltip>
            <TooltipTrigger asChild>
              <Button
                type="button"
                variant="outline"
                size="icon"
                disabled={disabled}
                aria-label={copyLabel}
                onClick={onCopy}
              >
                {copied === "copied" ? <Check /> : <Copy />}
              </Button>
            </TooltipTrigger>
            <TooltipContent>{copyLabel}</TooltipContent>
          </Tooltip>
        ) : (
          <Button
            type="button"
            variant={primaryDownload ? "ghost" : "outline"}
            disabled={disabled}
            onClick={onCopy}
          >
            {copied === "copied" ? (
              <Check data-icon="inline-start" />
            ) : (
              <Copy data-icon="inline-start" />
            )}
            {copyLabel}
          </Button>
        ))}
      <DropdownMenu>
        {iconOnly ? (
          <Tooltip>
            <TooltipTrigger asChild>
              <DropdownMenuTrigger asChild>
                <Button
                  type="button"
                  variant="outline"
                  size="icon"
                  disabled={disabled}
                  aria-label="Download QR code"
                >
                  <Download />
                </Button>
              </DropdownMenuTrigger>
            </TooltipTrigger>
            <TooltipContent>Download</TooltipContent>
          </Tooltip>
        ) : (
          <DropdownMenuTrigger asChild>
            <Button
              type="button"
              variant={primaryDownload ? "default" : "outline"}
              disabled={disabled}
            >
              <Download data-icon="inline-start" />
              Download
              <ChevronDown className="size-3 opacity-60" />
            </Button>
          </DropdownMenuTrigger>
        )}
        <DropdownMenuContent align="end">
          <DropdownMenuItem onSelect={() => onDownload("png")}>
            PNG
          </DropdownMenuItem>
          <DropdownMenuItem onSelect={() => onDownload("svg")}>
            SVG
          </DropdownMenuItem>
          <DropdownMenuItem onSelect={() => onDownload("jpeg")}>
            JPEG
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  )
}

function LogoThumb({ src }: { src?: string }) {
  return src ? (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={src}
      alt=""
      className="size-5 shrink-0 rounded-sm bg-white object-contain p-px ring-1 ring-black/10"
    />
  ) : (
    <span className="size-5 shrink-0 rounded-sm border border-muted-foreground/40 border-dashed" />
  )
}

type LogoChoice = {
  key: string
  label: string
  src?: string
  patch: Partial<QrDesign>
}

function LogoControl({
  design,
  locked,
  logos,
  onChange,
}: {
  design: QrDesign
  locked: boolean
  logos: QrLogos
  onChange: (patch: Partial<QrDesign>) => void
}) {
  const fileRef = React.useRef<HTMLInputElement>(null)
  const [upsellOpen, setUpsellOpen] = React.useState(false)
  const choices: LogoChoice[] = [
    {
      key: "spoo",
      label: "spoo",
      src: SPOO_MARK_DATA_URI,
      patch: { logo: "spoo" },
    },
    { key: "none", label: "No logo", patch: { logo: "none" } },
    ...logos.logos.map((l, i) => ({
      key: l.url,
      label: l.name || `Logo ${i + 1}`,
      src: l.src,
      patch: { logo: "custom" as const, logoUrl: l.url },
    })),
  ]
  const currentKey =
    design.logo === "custom"
      ? (design.logoUrl ?? "spoo")
      : (design.logo ?? "spoo")
  const current = choices.find((c) => c.key === currentKey) ?? choices[0]

  const mounted = React.useRef(true)
  React.useEffect(() => {
    mounted.current = true
    return () => {
      mounted.current = false
    }
  }, [])

  const onFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    e.target.value = ""
    if (!file) return
    logos
      .add(file)
      .then((logo) => {
        if (mounted.current) onChange({ logo: "custom", logoUrl: logo.url })
      })
      .catch((err) =>
        toast.error(
          err instanceof Error ? err.message : "Couldn't upload the logo"
        )
      )
  }

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button
            type="button"
            variant="outline"
            disabled={logos.adding}
            className="w-full justify-start"
          >
            <LogoThumb src={current.src} />
            <span className="min-w-0 flex-1 truncate text-left">
              {logos.adding ? "Uploading" : current.label}
            </span>
            <ChevronDown className="ml-auto size-3.5 shrink-0 opacity-60" />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent
          align="start"
          className="w-(--radix-dropdown-menu-trigger-width) min-w-52"
        >
          {choices.map((c) => (
            <DropdownMenuItem
              key={c.key}
              onSelect={() =>
                c.key !== "spoo" && locked
                  ? setUpsellOpen(true)
                  : onChange(c.patch)
              }
            >
              <LogoThumb src={c.src} />
              <span className="truncate">{c.label}</span>
              {c.key !== "spoo" && locked ? (
                <Crown className="ml-auto size-3.5 text-brand" />
              ) : (
                c.key === current.key && <Check className="ml-auto size-3.5" />
              )}
            </DropdownMenuItem>
          ))}
          {logos.signedIn && (
            <>
              <DropdownMenuSeparator />
              <DropdownMenuItem
                onSelect={() =>
                  locked ? setUpsellOpen(true) : fileRef.current?.click()
                }
              >
                <Upload className="size-4" />
                Upload logo
                {locked && <Crown className="ml-auto size-3.5 text-brand" />}
              </DropdownMenuItem>
            </>
          )}
        </DropdownMenuContent>
      </DropdownMenu>
      <input
        ref={fileRef}
        aria-label="Logo file"
        type="file"
        accept="image/png,image/jpeg,image/webp"
        onChange={onFile}
        className="hidden"
      />
      <UpsellDialog
        trigger={{ kind: "features", features: ["qr_custom_logo"] }}
        open={upsellOpen}
        onOpenChange={setUpsellOpen}
      />
    </>
  )
}

function ColorControl({
  value,
  onChange,
}: {
  value: string
  onChange: (color: string) => void
}) {
  const [hexDraft, setHexDraft] = React.useState<string | null>(null)
  const displayedHex = hexDraft ?? value.toUpperCase()
  const isPreset = FG_PRESETS.some(
    (c) => c.toUpperCase() === value.toUpperCase()
  )

  return (
    <div className="flex flex-wrap items-center gap-2.5">
      <div className="flex items-center gap-1.5">
        {FG_PRESETS.map((c) => {
          const active = value.toUpperCase() === c.toUpperCase()
          return (
            <button
              key={c}
              type="button"
              aria-label={`Use ${c}`}
              onClick={() => {
                setHexDraft(null)
                onChange(c)
              }}
              className={cn(
                "size-5 cursor-pointer rounded-full border border-black/15 transition-transform duration-150 hover:scale-110 dark:border-white/20",
                active &&
                  "ring-2 ring-ring ring-offset-2 ring-offset-background"
              )}
              style={{ backgroundColor: c }}
            />
          )
        })}
      </div>

      <Popover onOpenChange={(open) => !open && setHexDraft(null)}>
        <PopoverTrigger asChild>
          <button
            type="button"
            aria-label="Pick a custom color"
            className={cn(
              "inline-flex h-8 cursor-pointer items-center gap-2 rounded-lg border border-input bg-transparent px-2.5 font-mono text-foreground text-xs tabular-nums transition-colors duration-150 hover:bg-muted/60 focus-visible:border-ring focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring/50 dark:bg-input/30",
              !isPreset && "border-foreground/40"
            )}
          >
            <span
              className="size-3.5 shrink-0 rounded-sm ring-1 ring-black/15 dark:ring-white/20"
              style={{ backgroundColor: value }}
            />
            {value.toUpperCase()}
          </button>
        </PopoverTrigger>
        <PopoverContent
          align="start"
          className="w-56 space-y-3 p-3"
          onOpenAutoFocus={(e) => e.preventDefault()}
        >
          <div className="[&_.react-colorful]:h-44 [&_.react-colorful]:w-full [&_.react-colorful__hue]:mt-3 [&_.react-colorful__hue]:h-3 [&_.react-colorful__hue]:rounded-full [&_.react-colorful__pointer]:size-4 [&_.react-colorful__pointer]:border-2 [&_.react-colorful__saturation]:rounded-lg [&_.react-colorful__saturation]:border-0">
            <HexColorPicker
              color={value}
              onChange={(c) => {
                setHexDraft(null)
                onChange(c)
              }}
            />
          </div>
          <Input
            aria-label="QR color hex"
            value={displayedHex}
            onChange={(e) => {
              const raw = e.target.value.trim()
              const next = raw && !raw.startsWith("#") ? `#${raw}` : raw
              setHexDraft(next)
              if (HEX_RE.test(next)) onChange(next.toUpperCase())
            }}
            onBlur={() => setHexDraft(null)}
            spellCheck={false}
            maxLength={7}
            className="font-mono text-xs uppercase"
          />
        </PopoverContent>
      </Popover>
    </div>
  )
}

/**
 * Shared QR editor used in the popup and composer QR tab.
 * Specimen left, Color / Logo dropdown / 1-row Shape controls right.
 */
export function QrEditor({
  shortUrl,
  displayUrl,
  design,
  edit,
  feature,
  logos,
  showUrl = false,
}: {
  shortUrl: string
  displayUrl?: string
  design: QrDesign
  edit: (control: string, patch: Partial<QrDesign>) => void
  feature: FeatureState
  logos: QrLogos
  showUrl?: boolean
}) {
  const problem = qrScanProblem(design.fgColor, QR_BG_COLOR)
  const label = displayUrl ?? shortUrl.replace(/^https?:\/\//, "")

  return (
    <TooltipProvider delayDuration={250}>
      <div className="grid gap-6 sm:grid-cols-[200px_minmax(0,1fr)] sm:items-center">
        <div className="flex flex-col items-center justify-center gap-2.5 rounded-xl border border-border/60 bg-muted/30 p-3.5">
          <QrPreview shortUrl={shortUrl} design={design} size={152} />
          {showUrl && (
            <p
              className="w-full truncate text-center font-mono text-muted-foreground text-xs"
              translate="no"
            >
              {label}
            </p>
          )}
        </div>

        <div className="min-w-0 space-y-4">
          <div className="space-y-1.5">
            <div className="text-[13px] text-muted-foreground">Color</div>
            <ColorControl
              value={design.fgColor}
              onChange={(c) => edit("color", { fgColor: c })}
            />
            {problem && (
              <p aria-live="polite" className="text-[13px] text-destructive">
                {problem === "inverted"
                  ? "Needs a dark code."
                  : "Too light to scan."}
                <button
                  type="button"
                  onClick={() =>
                    edit("color", {
                      fgColor: darkenUntilScannable(
                        design.fgColor,
                        QR_BG_COLOR
                      ),
                    })
                  }
                  className="ml-2 cursor-pointer text-foreground underline underline-offset-4 transition-colors duration-150 hover:text-foreground/80"
                >
                  Darken
                </button>
              </p>
            )}
          </div>

          {feature !== "hidden" && (
            <div className="space-y-1.5">
              <span className="flex items-center gap-1.5">
                <span className="text-[13px] text-muted-foreground">Logo</span>
                {feature === "locked" && (
                  <FeatureMark feature="qr_custom_logo" />
                )}
              </span>
              <LogoControl
                design={design}
                locked={feature === "locked"}
                logos={logos}
                onChange={(patch) => edit("logo", patch)}
              />
            </div>
          )}

          <div className="flex flex-wrap items-end gap-x-4 gap-y-3">
            <div className="space-y-1.5">
              <div className="text-[13px] text-muted-foreground">Dots</div>
              <Segmented<DotStyle>
                value={design.dotStyle}
                onChange={(v) => edit("dot", { dotStyle: v })}
                options={[
                  {
                    value: "square",
                    icon: DotSquareIcon,
                    ariaLabel: "Square dots",
                    tooltip: "Square",
                  },
                  {
                    value: "rounded",
                    icon: DotRoundedIcon,
                    ariaLabel: "Rounded dots",
                    tooltip: "Rounded",
                  },
                  {
                    value: "extra-rounded",
                    icon: DotBlobIcon,
                    ariaLabel: "Connected dots",
                    tooltip: "Connected",
                  },
                ]}
              />
            </div>
            <div className="space-y-1.5">
              <div className="text-[13px] text-muted-foreground">Markers</div>
              <Segmented<MarkerBorderStyle>
                value={design.markerBorderStyle}
                onChange={(v) => edit("marker", { markerBorderStyle: v })}
                options={[
                  {
                    value: "square",
                    icon: MarkerSquareIcon,
                    ariaLabel: "Square markers",
                    tooltip: "Square",
                  },
                  {
                    value: "rounded-square",
                    icon: MarkerRoundedIcon,
                    ariaLabel: "Rounded markers",
                    tooltip: "Rounded",
                  },
                  {
                    value: "circle",
                    icon: MarkerCircleIcon,
                    ariaLabel: "Circle markers",
                    tooltip: "Circle",
                  },
                ]}
              />
            </div>
            <div className="space-y-1.5">
              <div className="text-[13px] text-muted-foreground">Center</div>
              <Segmented<MarkerCenterStyle>
                value={design.markerCenterStyle}
                onChange={(v) => edit("center", { markerCenterStyle: v })}
                options={[
                  {
                    value: "square",
                    icon: CenterSquareIcon,
                    ariaLabel: "Square marker centers",
                    tooltip: "Square",
                  },
                  {
                    value: "circle",
                    icon: CenterCircleIcon,
                    ariaLabel: "Circle marker centers",
                    tooltip: "Circle",
                  },
                ]}
              />
            </div>
          </div>
        </div>
      </div>
    </TooltipProvider>
  )
}

/**
 * Framed QR preview section for the edit sidebar and link detail page.
 * Actions sit top-right (copy, download, edit); clicking edit or the code
 * opens the single QrModal.
 */
export function QrSummaryCard({
  shortUrl,
  alias,
  link,
}: {
  shortUrl: string
  alias: string
  link: Pick<UrlListItem, "id" | "qr_style">
}) {
  const [open, setOpen] = React.useState(false)
  const { base, render } = useQrBase()
  const design = render(link.qr_style ? designFromStyle(link.qr_style) : base)

  return (
    <TooltipProvider delayDuration={250}>
      <div className="space-y-4">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <h3 className="font-medium text-[15px] text-foreground">
                QR code
              </h3>
              <InfoHint label="About QR codes">
                Customize how this link&apos;s QR code looks when downloaded or
                copied. Scans count in link analytics.
              </InfoHint>
            </div>
            <p className="mt-0.5 text-[13px] text-muted-foreground">
              Scans land in this link&apos;s analytics.
            </p>
          </div>

          <div className="flex shrink-0 items-center gap-1.5">
            <QrExportActions
              shortUrl={shortUrl}
              alias={alias}
              design={design}
              iconOnly
            />
            <Tooltip>
              <TooltipTrigger asChild>
                <Button
                  type="button"
                  variant="outline"
                  size="icon"
                  aria-label="Edit QR code"
                  onClick={() => setOpen(true)}
                >
                  <Pencil />
                </Button>
              </TooltipTrigger>
              <TooltipContent>Edit QR code</TooltipContent>
            </Tooltip>
          </div>
        </div>

        <button
          type="button"
          aria-label="Edit QR code style"
          onClick={() => setOpen(true)}
          className="flex w-full cursor-pointer flex-col items-center justify-center rounded-xl border border-border/60 bg-muted/30 py-6 transition-colors duration-150 hover:border-foreground/25 hover:bg-muted/45 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <QrPreview
            shortUrl={shortUrl}
            design={design}
            size={168}
            className="p-2.5"
          />
        </button>
      </div>

      <QrModal
        open={open}
        onOpenChange={setOpen}
        shortUrl={shortUrl}
        alias={alias}
        link={link}
      />
    </TooltipProvider>
  )
}

/** Counts each control once per mount: a usage signal, not a firehose. */
export function useTrackedEdit(
  apply: (patch: Partial<QrDesign>) => void
): (control: string, patch: Partial<QrDesign>) => void {
  const seen = React.useRef(new Set<string>())
  return React.useCallback(
    (control, patch) => {
      if (!seen.current.has(control)) {
        seen.current.add(control)
        trackUiAction("qr_customized", control)
      }
      apply(patch)
    },
    [apply]
  )
}

/**
 * The QR popup: edits save to the link on a debounce and flush on close.
 * Without a link (the landing shortener), edits stay local to the popup.
 */
export function QrModal({
  open,
  onOpenChange,
  shortUrl,
  alias,
  link,
  onSaved,
}: {
  open: boolean
  onOpenChange: (v: boolean) => void
  shortUrl: string
  alias: string
  link?: Pick<UrlListItem, "id" | "qr_style">
  onSaved?: (saved: UrlListItem) => void
}) {
  const queryClient = useQueryClient()
  const { feature, base, render, logos } = useQrBase()
  const [draft, setDraft] = React.useState<QrDesign | null>(null)
  const [saveState, setSaveState] = React.useState<"idle" | "saving" | "saved">(
    "idle"
  )
  const saveTimer = React.useRef<ReturnType<typeof setTimeout> | null>(null)
  const pendingSave = React.useRef<{ id: string; design: QrDesign } | null>(
    null
  )
  const saveSeq = React.useRef(0)
  const openRef = React.useRef(open)
  const linkIdRef = React.useRef(link?.id ?? null)
  const onSavedRef = React.useRef(onSaved)
  openRef.current = open
  linkIdRef.current = link?.id ?? null
  onSavedRef.current = onSaved

  const normalizeForSave = React.useCallback(
    (d: QrDesign): QrDesign => {
      if (feature !== "enabled") {
        return { ...d, logo: "spoo", logoUrl: undefined }
      }
      if (
        d.logo === "custom" &&
        logos.loaded &&
        (!d.logoUrl || !logos.logos.some((l) => l.url === d.logoUrl))
      ) {
        return { ...d, logo: "spoo", logoUrl: undefined }
      }
      return d
    },
    [feature, logos.loaded, logos.logos]
  )

  const commitSave = React.useCallback(
    (target: { id: string; design: QrDesign }) => {
      pendingSave.current = null
      const seq = ++saveSeq.current
      if (openRef.current && linkIdRef.current === target.id) {
        setSaveState("saving")
      }
      updateUrl(target.id, {
        qr_style: styleFromDesign(normalizeForSave(target.design)),
      })
        .then((saved) => {
          queryClient.invalidateQueries({ queryKey: ["urls"] })
          queryClient.invalidateQueries({ queryKey: ["url"] })
          onSavedRef.current?.(saved)
          if (
            openRef.current &&
            linkIdRef.current === target.id &&
            saveSeq.current === seq
          ) {
            setSaveState("saved")
          }
        })
        .catch(() => {
          if (
            openRef.current &&
            linkIdRef.current === target.id &&
            saveSeq.current === seq
          ) {
            setSaveState("idle")
          }
          toast.error("Couldn't save the QR style")
        })
    },
    [normalizeForSave, queryClient]
  )

  const cancelPending = React.useCallback(() => {
    if (saveTimer.current) {
      clearTimeout(saveTimer.current)
      saveTimer.current = null
    }
    pendingSave.current = null
  }, [])

  const flushPending = React.useCallback(() => {
    if (saveTimer.current) {
      clearTimeout(saveTimer.current)
      saveTimer.current = null
    }
    if (pendingSave.current) commitSave(pendingSave.current)
  }, [commitSave])

  React.useEffect(() => () => flushPending(), [flushPending])

  // Flush and reset draft/saveState whenever the dialog closes or switches links.
  React.useEffect(() => {
    if (!open) {
      flushPending()
      setDraft(null)
      setSaveState("idle")
    }
  }, [open, flushPending])

  React.useEffect(() => {
    return () => {
      flushPending()
      setDraft(null)
      setSaveState("idle")
    }
  }, [link?.id, flushPending])

  const handleOpenChange = (next: boolean) => {
    if (!next) {
      flushPending()
      setDraft(null)
      setSaveState("idle")
    }
    onOpenChange(next)
  }

  const design =
    draft ?? (link?.qr_style ? designFromStyle(link.qr_style) : base)
  const shown = render(design)
  const exportable = qrScanProblem(design.fgColor, QR_BG_COLOR) === null
  const customized = !isDefaultQrDesign(shown)

  const scheduleSave = (next: QrDesign) => {
    if (!link) return
    pendingSave.current = { id: link.id, design: next }
    setSaveState("saving")
    if (saveTimer.current) clearTimeout(saveTimer.current)
    saveTimer.current = setTimeout(() => {
      saveTimer.current = null
      if (pendingSave.current) commitSave(pendingSave.current)
    }, 400)
  }

  const edit = useTrackedEdit((patch) => {
    const next = { ...design, ...patch }
    setDraft(next)
    if (qrScanProblem(next.fgColor, QR_BG_COLOR) === null) {
      scheduleSave(next)
    } else {
      cancelPending()
      setSaveState("idle")
    }
  })

  const resetToDefault = () => {
    setDraft(DEFAULT_DESIGN)
    scheduleSave(DEFAULT_DESIGN)
  }

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent className="gap-5 p-6 sm:max-w-[580px]">
        <TooltipProvider delayDuration={250}>
          <DialogHeader>
            <DialogTitle className="flex items-center gap-1.5">
              QR code
              <InfoHint label="About QR codes">
                Style how this link&apos;s QR code renders when downloaded or
                copied. Scans count in this link&apos;s analytics.
              </InfoHint>
            </DialogTitle>
            <DialogDescription>
              Scans land in this link&apos;s analytics.
            </DialogDescription>
          </DialogHeader>

          <QrEditor
            shortUrl={shortUrl}
            design={shown}
            edit={edit}
            feature={feature}
            logos={logos}
          />

          <div className="flex items-center justify-between gap-3 pt-1">
            <div className="flex items-center gap-3">
              {customized && (
                <Button type="button" variant="ghost" onClick={resetToDefault}>
                  <RotateCcw data-icon="inline-start" />
                  Reset
                </Button>
              )}
              <span className="text-[13px] text-muted-foreground">
                {link && saveState === "saving"
                  ? "Saving…"
                  : link && saveState === "saved"
                    ? "Saved"
                    : null}
              </span>
            </div>
            <QrExportActions
              shortUrl={shortUrl}
              alias={alias}
              design={shown}
              disabled={!exportable}
              primaryDownload
            />
          </div>
        </TooltipProvider>
      </DialogContent>
    </Dialog>
  )
}
