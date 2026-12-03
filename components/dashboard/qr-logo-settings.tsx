"use client"

import * as React from "react"
import { Crown, Upload } from "lucide-react"
import { toast } from "sonner"

import { useFeature } from "@/hooks/use-entitlements"
import { useQrLogos } from "@/hooks/use-qr-logos"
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
      {logos.logos.map((logo, i) => (
        <Row
          key={logo.id}
          label={
            <>
              {logo.src ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={logo.src}
                  alt=""
                  className="size-9 rounded-md bg-white object-contain p-1 ring-1 ring-foreground/10"
                />
              ) : (
                <span className="size-9 rounded-md bg-muted" />
              )}
              <span className="truncate">{logo.name || `Logo ${i + 1}`}</span>
            </>
          }
        >
          <Button variant="outline" size="sm" onClick={() => remove(logo.id)}>
            Remove
          </Button>
        </Row>
      ))}
      <Row
        label="Upload a logo"
        description="png, jpeg or webp, up to 512 KB. Links already using a removed logo keep it."
      >
        <ProLock
          feature="qr_custom_logo"
          locked={locked}
          message="Upgrade to Pro to put your own logo in your QR codes."
          align="end"
        >
          {(upsell) => (
            <Button
              variant="outline"
              disabled={logos.adding}
              onClick={() => (locked ? upsell() : fileRef.current?.click())}
            >
              {locked ? (
                <Crown data-icon="inline-start" />
              ) : (
                <Upload data-icon="inline-start" />
              )}
              {logos.adding ? "Uploading" : "Upload"}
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
    </>
  )
}
