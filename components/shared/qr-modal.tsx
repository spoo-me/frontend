"use client"

import * as React from "react"
import { useQueryClient } from "@tanstack/react-query"
import { motion } from "motion/react"
import { Check, ChevronDown, Copy, Crown, Download, Upload } from "lucide-react"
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
import { ProLock } from "@/components/plan/pro-lock"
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
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover"
import { Segmented } from "@/components/dashboard/segmented"

/* Style glyphs: one module (dots) or one finder ring (markers), drawn the
   way the style actually renders, so the segments need no words. */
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

/**
 * What every QR surface starts from and renders through: the default look,
 * the account's uploaded logos, and the plan applied.
 */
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
  size = 140,
}: {
  shortUrl: string
  design: QrDesign
  size?: number
}) {
  const svg = React.useMemo(
    () => qrSvgString(getQrRenderProps(shortUrl, design, { size, margin: 2 })),
    [shortUrl, design, size]
  )
  return (
    <div className="rounded-lg bg-white p-2 ring-1 ring-foreground/10">
      <motion.div
        key={svg}
        initial={{ opacity: 0.4 }}
        animate={{ opacity: 1 }}
        transition={{ duration: 0.15 }}
        role="img"
        aria-label={`QR code for ${shortUrl}`}
        style={{ width: size, height: size }}
        className="[&_svg]:size-full"
        dangerouslySetInnerHTML={{ __html: svg }}
      />
    </div>
  )
}

/** The style rows. `edit` names the control so usage is counted once each. */
export function QrControls({
  design,
  edit,
  feature,
  logos,
  stacked = false,
}: {
  design: QrDesign
  edit: (control: string, patch: Partial<QrDesign>) => void
  feature: FeatureState
  logos: QrLogos
  /** Labels above controls in a two-column grid, as composer tabs lay out. */
  stacked?: boolean
}) {
  const problem = qrScanProblem(design.fgColor, QR_BG_COLOR)
  return (
    <StackedRows.Provider value={stacked}>
      <div
        className={cn(
          "min-w-0",
          stacked
            ? "grid grid-cols-2 gap-x-6 gap-y-5"
            : "flex flex-col justify-center gap-1"
        )}
      >
        {feature !== "hidden" && (
          <Row label="Logo">
            <LogoControl
              design={design}
              locked={feature === "locked"}
              logos={logos}
              onChange={(patch) => edit("logo", patch)}
            />
          </Row>
        )}
        <Row label="Dots">
          <Segmented<DotStyle>
            value={design.dotStyle}
            onChange={(v) => edit("dot", { dotStyle: v })}
            options={[
              {
                value: "square",
                icon: DotSquareIcon,
                ariaLabel: "Square dots",
              },
              {
                value: "rounded",
                icon: DotRoundedIcon,
                ariaLabel: "Rounded dots",
              },
              {
                value: "extra-rounded",
                icon: DotBlobIcon,
                ariaLabel: "Connected dots",
              },
            ]}
          />
        </Row>
        <Row label="Markers">
          <Segmented<MarkerBorderStyle>
            value={design.markerBorderStyle}
            onChange={(v) => edit("marker", { markerBorderStyle: v })}
            options={[
              {
                value: "square",
                icon: MarkerSquareIcon,
                ariaLabel: "Square markers",
              },
              {
                value: "rounded-square",
                icon: MarkerRoundedIcon,
                ariaLabel: "Rounded markers",
              },
              {
                value: "circle",
                icon: MarkerCircleIcon,
                ariaLabel: "Circle markers",
              },
            ]}
          />
        </Row>
        <Row label="Center">
          <Segmented<MarkerCenterStyle>
            value={design.markerCenterStyle}
            onChange={(v) => edit("center", { markerCenterStyle: v })}
            options={[
              {
                value: "square",
                icon: CenterSquareIcon,
                ariaLabel: "Square marker centers",
              },
              {
                value: "circle",
                icon: CenterCircleIcon,
                ariaLabel: "Circle marker centers",
              },
            ]}
          />
        </Row>
        <Row label="Color">
          <ColorControl
            value={design.fgColor}
            onChange={(c) => edit("color", { fgColor: c })}
          />
        </Row>
        {/* Fixed slot: the panel never changes height when the scan guard speaks. */}
        <p
          aria-live="polite"
          className={cn(
            "h-5 text-[13px]",
            stacked ? "col-span-2" : "text-right"
          )}
        >
          {problem && (
            <>
              <span className="text-destructive">
                {problem === "inverted"
                  ? "Needs a dark code"
                  : "Too light to scan"}
              </span>
              <button
                type="button"
                onClick={() =>
                  edit("color", {
                    fgColor: darkenUntilScannable(design.fgColor, QR_BG_COLOR),
                  })
                }
                className="ml-2 text-foreground underline underline-offset-2 transition-colors duration-150 hover:text-foreground/80"
              >
                Darken
              </button>
            </>
          )}
        </p>
      </div>
    </StackedRows.Provider>
  )
}

const StackedRows = React.createContext(false)

function Row({
  label,
  children,
}: {
  label: string
  children: React.ReactNode
}) {
  if (React.useContext(StackedRows))
    return (
      <div className="space-y-2.5">
        <div className="font-medium text-foreground text-sm">{label}</div>
        <div className="flex">{children}</div>
      </div>
    )
  return (
    <div className="flex h-9 items-center justify-between gap-3">
      <span className="text-[13px] text-muted-foreground">{label}</span>
      {children}
    </div>
  )
}

function LogoThumb({ src }: { src?: string }) {
  return src ? (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={src}
      alt=""
      className="size-5 shrink-0 rounded-sm bg-white object-contain p-px ring-1 ring-foreground/10"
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

/** The spoo mark, no logo, or one of the account's uploads, each shown as
    itself; uploading here adds to that same list. Anything but the mark
    is Pro. */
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
  // A custom logo that is no longer in the list draws the mark, so it reads as one.
  const current = choices.find((c) => c.key === currentKey) ?? choices[0]

  const onFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    e.target.value = ""
    if (!file) return
    logos
      .add(file)
      .then((logo) => onChange({ logo: "custom", logoUrl: logo.url }))
      .catch((err) =>
        toast.error(
          err instanceof Error ? err.message : "Couldn't upload the logo"
        )
      )
  }

  return (
    <ProLock
      feature="qr_custom_logo"
      locked={locked}
      message="Upgrade to Pro to hide the spoo logo or use your own."
      align="end"
    >
      {(upsell) => (
        <>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button
                variant="outline"
                disabled={logos.adding}
                className="max-w-48"
              >
                <LogoThumb src={current.src} />
                <span className="truncate">
                  {logos.adding ? "Uploading" : current.label}
                </span>
                <ChevronDown className="size-3 opacity-60" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-56">
              {choices.map((c) => (
                <DropdownMenuItem
                  key={c.key}
                  onSelect={() =>
                    c.key !== "spoo" && locked ? upsell() : onChange(c.patch)
                  }
                >
                  <LogoThumb src={c.src} />
                  <span className="truncate">{c.label}</span>
                  {c.key !== "spoo" && locked ? (
                    <Crown className="ml-auto size-3.5 text-brand" />
                  ) : (
                    c.key === current.key && (
                      <Check className="ml-auto size-3.5" />
                    )
                  )}
                </DropdownMenuItem>
              ))}
              {logos.signedIn && (
                <>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem
                    onSelect={() =>
                      locked ? upsell() : fileRef.current?.click()
                    }
                  >
                    <Upload className="size-4" />
                    Upload logo
                    {locked && (
                      <Crown className="ml-auto size-3.5 text-brand" />
                    )}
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
        </>
      )}
    </ProLock>
  )
}

function ColorControl({
  value,
  onChange,
}: {
  value: string
  onChange: (color: string) => void
}) {
  const preset = FG_PRESETS.some((c) => c.toUpperCase() === value.toUpperCase())
  return (
    <div className="flex items-center gap-1.5">
      {FG_PRESETS.map((c) => (
        <button
          key={c}
          type="button"
          aria-label={`Use ${c}`}
          onClick={() => onChange(c)}
          className={cn(
            "size-4.5 rounded-full border border-black/10 transition-transform duration-150 hover:scale-110 dark:border-white/20",
            value.toUpperCase() === c.toUpperCase() &&
              "ring-2 ring-ring ring-offset-1 ring-offset-card"
          )}
          style={{ backgroundColor: c }}
        />
      ))}
      <Popover>
        <PopoverTrigger asChild>
          <button
            type="button"
            aria-label="Pick a custom color"
            className={cn(
              "size-4.5 rounded-full border border-black/10 transition-transform duration-150 hover:scale-110 dark:border-white/20",
              "bg-[conic-gradient(#B91C1C,#6D28D9,#1E40AF,#166534,#B91C1C)]",
              !preset && "ring-2 ring-ring ring-offset-1 ring-offset-card"
            )}
          />
        </PopoverTrigger>
        <PopoverContent
          align="end"
          className="w-56 p-3"
          onOpenAutoFocus={(e) => e.preventDefault()}
        >
          <div className="[&_.react-colorful]:h-44 [&_.react-colorful]:w-full [&_.react-colorful__hue]:mt-3 [&_.react-colorful__hue]:h-3 [&_.react-colorful__hue]:rounded-full [&_.react-colorful__pointer]:size-4 [&_.react-colorful__pointer]:border-2 [&_.react-colorful__saturation]:rounded-lg [&_.react-colorful__saturation]:border-0">
            <HexColorPicker color={value} onChange={onChange} />
          </div>
          <p className="mt-2.5 text-center font-mono text-[11px] text-muted-foreground tabular-nums">
            {value.toUpperCase()}
          </p>
        </PopoverContent>
      </Popover>
    </div>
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
 * The QR popup: this link's code, editable in place; edits save to the link. Without a link (the landing
 * shortener) edits stay in the popup. Feedback for copy is inline: the
 * landing page has no Toaster.
 */
export function QrModal({
  open,
  onOpenChange,
  shortUrl,
  alias,
  link,
}: {
  open: boolean
  onOpenChange: (v: boolean) => void
  shortUrl: string
  alias: string
  link?: Pick<UrlListItem, "id" | "qr_style">
}) {
  const queryClient = useQueryClient()
  const { feature, base, render, logos } = useQrBase()
  const [draft, setDraft] = React.useState<QrDesign | null>(null)
  const [copied, setCopied] = React.useState<"idle" | "copied" | "failed">(
    "idle"
  )
  const saveTimer = React.useRef<ReturnType<typeof setTimeout> | null>(null)

  React.useEffect(() => {
    if (open) {
      setDraft(null)
      setCopied("idle")
    }
  }, [open, link?.qr_style])
  React.useEffect(
    () => () => {
      if (saveTimer.current) clearTimeout(saveTimer.current)
    },
    []
  )

  const design =
    draft ?? (link?.qr_style ? designFromStyle(link.qr_style) : base)
  const shown = render(design)
  const exportable = qrScanProblem(design.fgColor, QR_BG_COLOR) === null

  const saveLink = (next: QrDesign) => {
    if (!link) return
    if (saveTimer.current) clearTimeout(saveTimer.current)
    // Debounced: color-picker drags emit dozens of patches per second.
    saveTimer.current = setTimeout(() => {
      updateUrl(link.id, { qr_style: styleFromDesign(next) })
        .then(() => queryClient.invalidateQueries({ queryKey: ["urls"] }))
        .catch(() => toast.error("Couldn't save the QR style"))
    }, 400)
  }

  const edit = useTrackedEdit((patch) => {
    const next = { ...design, ...patch }
    setDraft(next)
    if (qrScanProblem(next.fgColor, QR_BG_COLOR) === null) saveLink(next)
  })

  const onDownload = (format: QrExportFormat) => {
    trackUiAction("qr_downloaded", format)
    void downloadQr(shortUrl, alias, shown, format)
  }

  const onCopy = () => {
    trackUiAction("qr_copied")
    copyQrPng(shortUrl, shown)
      .then(() => setCopied("copied"))
      .catch(() => setCopied("failed"))
    window.setTimeout(() => setCopied("idle"), 2000)
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>QR code</DialogTitle>
          <DialogDescription>
            Scans land in this link&apos;s analytics.
          </DialogDescription>
        </DialogHeader>

        <div className="grid gap-8 py-2 sm:grid-cols-[auto_1fr]">
          <div className="flex items-center justify-center">
            <QrPreview shortUrl={shortUrl} design={shown} size={180} />
          </div>
          <QrControls
            design={shown}
            edit={edit}
            feature={feature}
            logos={logos}
          />
        </div>

        <div className="flex items-center justify-end gap-2">
          {canCopyImage() && (
            <Button variant="ghost" disabled={!exportable} onClick={onCopy}>
              {copied === "copied" ? (
                <Check className="size-3.5" />
              ) : (
                <Copy className="size-3.5" />
              )}
              {copied === "copied"
                ? "Copied"
                : copied === "failed"
                  ? "Couldn't copy"
                  : "Copy image"}
            </Button>
          )}
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button disabled={!exportable}>
                <Download className="size-3.5" />
                Download
                <ChevronDown className="size-3 opacity-60" />
              </Button>
            </DropdownMenuTrigger>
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
      </DialogContent>
    </Dialog>
  )
}
