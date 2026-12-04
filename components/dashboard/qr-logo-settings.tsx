"use client"

import * as React from "react"
import { Crown, Upload, X } from "lucide-react"
import { toast } from "sonner"

import { useFeature } from "@/hooks/use-entitlements"
import { useQrLogos } from "@/hooks/use-qr-logos"
import { PRO_BUTTON } from "@/components/plan/pro-mark"
import { ProLock } from "@/components/plan/pro-lock"
import { Button } from "@/components/ui/button"
import { Row } from "@/components/dashboard/settings-row"

/**
 * The logos the account can put in the middle of its QR codes. Every
 * link's logo menu lists these, and uploading there adds here.
 */
export function QrLogoSettings() {
  const feature = useFeature("qr_custom_logo")
  const logos = useQrLogos()
  const fileRef = React.useRef<HTMLInputElement>(null)
  const locked = feature !== "enabled"

  const onFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    e.target.value = ""
    if (!file) return
    logos
      .add(file)
      .catch((err) =>
        toast.error(
          err instanceof Error ? err.message : "Couldn't upload the logo"
        )
      )
  }

  const remove = (id: string) =>
    logos.remove(id).catch(() => toast.error("Couldn't remove the logo"))

  return (
    <>
      <Row label="Custom logos" description="PNG, JPEG or WebP, up to 512 KB.">
        <ProLock
          feature="qr_custom_logo"
          locked={locked}
          message="Upgrade to Pro to put your own logo in your QR codes."
          align="end"
        >
          {(upsell) => (
            <Button
              variant={locked ? "default" : "outline"}
              className={locked ? PRO_BUTTON : undefined}
              disabled={logos.adding}
              onClick={() => (locked ? upsell() : fileRef.current?.click())}
            >
              {locked ? (
                <Crown data-icon="inline-start" />
              ) : (
                <Upload data-icon="inline-start" />
              )}
              {logos.adding ? "Uploading" : "Upload logo"}
            </Button>
          )}
        </ProLock>
        <input
          ref={fileRef}
          aria-label="QR logo file"
          type="file"
          accept="image/png,image/jpeg,image/webp"
          onChange={onFile}
          className="hidden"
        />
      </Row>

      {logos.logos.length > 0 && (
        <div className="space-y-3 px-5 py-4">
          <div className="flex flex-wrap gap-3">
            {logos.logos.map((logo, i) => {
              const name = logo.name || `Logo ${i + 1}`
              return (
                <div
                  key={logo.id}
                  className="group relative flex w-20 flex-col items-center gap-1.5"
                >
                  <div className="relative flex size-14 items-center justify-center rounded-lg bg-white p-2 ring-1 ring-black/10">
                    {logo.src || logo.url ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={logo.src ?? logo.url}
                        alt={name}
                        className="size-full object-contain"
                      />
                    ) : (
                      <span className="size-full rounded bg-muted" />
                    )}
                    <button
                      type="button"
                      aria-label={`Remove ${name}`}
                      onClick={() => remove(logo.id)}
                      className="absolute -top-1.5 -right-1.5 flex size-5 cursor-pointer items-center justify-center rounded-full border border-border bg-popover text-muted-foreground shadow-xs transition-opacity duration-150 hover:border-destructive/40 hover:text-destructive focus-visible:opacity-100 sm:opacity-0 sm:group-hover:opacity-100"
                    >
                      <X className="size-3" />
                    </button>
                  </div>
                  <span className="w-full truncate text-center text-muted-foreground text-xs">
                    {name}
                  </span>
                </div>
              )
            })}
          </div>
          <p className="text-[13px] text-muted-foreground/70">
            Removing a logo reverts links using it to the spoo mark.
          </p>
        </div>
      )}
    </>
  )
}
