"use client"

import * as React from "react"
import Link from "next/link"
import { usePathname } from "next/navigation"
import {
  Activity,
  ChartLine,
  Check,
  Globe,
  Image as ImageIcon,
  QrCode,
  Route,
  type LucideIcon,
} from "lucide-react"

import type { FeatureName } from "@/lib/api"
import { useEntitlements, useLimit } from "@/hooks/use-entitlements"
import {
  openLinkComposer,
  queueLinkComposer,
} from "@/components/dashboard/links/composer"
import { cn } from "@/lib/utils"

type Capability = {
  id: string
  title: string
  description: string
  href: string
  cta: string
  icon: LucideIcon
  features: readonly FeatureName[]
  composerTab?: "metadata" | "targeting"
}

export function ProWelcomeReadyStep({
  onLaunch,
  hasVerifiedDomain = false,
}: {
  onLaunch: () => void
  hasVerifiedDomain?: boolean
}) {
  const pathname = usePathname()
  const { entitlements } = useEntitlements()
  const domainLimit = useLimit("custom_domains_max")
  const domainMax = domainLimit.max > 0 ? domainLimit.max : 5

  const capabilities = React.useMemo<readonly Capability[]>(() => {
    const all: readonly Capability[] = [
      {
        id: "domains",
        title: "Custom domains",
        description: domainLimit.unlimited
          ? "Connect unlimited branded domains."
          : `Connect up to ${domainMax} branded domains.`,
        href: "/dashboard/domains",
        cta: "Manage",
        icon: Globe,
        features: ["custom_domains"],
      },
      {
        id: "previews",
        title: "Custom social previews",
        description: "Control the title, description and share image per link.",
        href: "/dashboard/links",
        cta: "Create",
        icon: ImageIcon,
        features: ["custom_meta_tags"],
        composerTab: "metadata",
      },
      {
        id: "routing",
        title: "Geo, A/B and schedules",
        description: "Route by country, split variants, or schedule a launch.",
        href: "/dashboard/links",
        cta: "Create",
        icon: Route,
        features: ["geo_targeting", "ab_variants", "link_scheduling"],
        composerTab: "targeting",
      },
      {
        id: "live",
        title: "Live click stream",
        description: "Watch clicks arrive across every link in real time.",
        href: "/dashboard/live",
        cta: "Open",
        icon: Activity,
        features: ["live_click_stream"],
      },
      {
        id: "analytics",
        title: "Two-year analytics",
        description:
          "Keep two years of click history with full viral tracking.",
        href: "/dashboard/analytics",
        cta: "View",
        icon: ChartLine,
        features: ["analytics_extra_views", "viral_full_tracking"],
      },
      {
        id: "qr",
        title: "Branded QR codes",
        description: "Put your logo in the center of every QR code.",
        href: "/dashboard/settings",
        cta: "Set logo",
        icon: QrCode,
        features: ["qr_custom_logo"],
      },
    ]
    return all.filter((item) =>
      item.features.some((key) => entitlements?.features[key] !== "hidden")
    )
  }, [domainLimit.unlimited, domainMax, entitlements?.features])

  return (
    <div className="divide-y divide-border/60 overflow-hidden rounded-xl border border-border/60 bg-muted/25">
      {capabilities.map((item) => {
        const Icon = item.icon
        const done = item.id === "domains" && hasVerifiedDomain
        const ctaLabel =
          item.id === "domains"
            ? hasVerifiedDomain
              ? "Manage"
              : "Connect"
            : item.cta

        return (
          <div
            key={item.id}
            className={cn(
              "flex items-center justify-between gap-3 px-3.5 py-2.5 transition-colors hover:bg-muted/35",
              done && "bg-muted/15"
            )}
          >
            <div className="flex min-w-0 items-center gap-3">
              <span
                className={cn(
                  "flex size-8 shrink-0 items-center justify-center rounded-lg border",
                  done
                    ? "border-live/30 bg-live/15 text-live"
                    : "border-border/60 bg-card text-foreground/80"
                )}
              >
                {done ? (
                  <Check className="size-4" strokeWidth={2.25} />
                ) : (
                  <Icon className="size-4" strokeWidth={1.75} />
                )}
              </span>
              <div className="min-w-0">
                <p className="truncate font-medium text-foreground text-sm">
                  {item.title}
                </p>
                <p className="truncate text-[13px] text-muted-foreground">
                  {item.description}
                </p>
              </div>
            </div>

            <Link
              href={item.href}
              onClick={(e) => {
                if (
                  e.metaKey ||
                  e.ctrlKey ||
                  e.shiftKey ||
                  e.altKey ||
                  e.button !== 0
                ) {
                  return
                }
                onLaunch()
                if (item.composerTab) {
                  if (pathname === item.href) {
                    openLinkComposer({ tab: item.composerTab })
                  } else {
                    queueLinkComposer({ tab: item.composerTab }, item.href)
                  }
                }
              }}
              className="inline-flex h-8 shrink-0 items-center justify-center rounded-lg border border-border/80 bg-card px-3 font-medium text-[13px] text-foreground shadow-soft transition-colors hover:bg-muted/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/50 active:translate-y-px"
            >
              {ctaLabel}
            </Link>
          </div>
        )
      })}
    </div>
  )
}
