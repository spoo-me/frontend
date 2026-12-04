"use client"

import * as React from "react"
import { useQuery } from "@tanstack/react-query"
import { X } from "lucide-react"

import { listCustomDomains, type UrlListItem } from "@/lib/api"
import { domainOf, formatCount, formatWhen } from "@/lib/format"
import { cn } from "@/lib/utils"
import { Favicon } from "@/components/dashboard/dim-icon"
import { Button } from "@/components/ui/button"
import {
  Sheet,
  SheetClose,
  SheetContent,
  SheetTitle,
} from "@/components/ui/sheet"
import { StatusPill } from "@/components/dashboard/status-pill"
import { ScheduledState } from "@/components/dashboard/links/scheduled-state"
import { useFeature } from "@/hooks/use-entitlements"
import { CopyButton } from "@/components/dashboard/copy-button"
import {
  LinkActions,
  shortUrlOf,
} from "@/components/dashboard/links/link-actions"
import { LinkSettingsForm } from "@/components/dashboard/links/link-settings-form"

/**
 * Quick edit sidebar: URL-addressable (?link=alias, wired by the links page).
 * Sticky header + scrollable settings bands + pinned save bar when dirty.
 */
export function LinkSheet({
  link,
  open,
  onOpenChange,
  onSaved,
}: {
  link: UrlListItem | null
  open: boolean
  onOpenChange: (open: boolean) => void
  onSaved?: (next: UrlListItem) => void
}) {
  const [collapsed, setCollapsed] = React.useState(false)
  React.useEffect(() => {
    setCollapsed(false)
  }, [link?.id, open])

  const handleBodyScroll = React.useCallback(
    (e: React.UIEvent<HTMLDivElement>) => {
      const el = e.currentTarget
      const y = el.scrollTop
      setCollapsed((prev) => {
        if (!prev && y > 40 && el.scrollHeight - el.clientHeight > 140)
          return true
        if (prev && y < 10) return false
        return prev
      })
    },
    []
  )

  const showDomains = useFeature("custom_domains") === "enabled"
  const domains = useQuery({
    queryKey: ["domains"],
    queryFn: listCustomDomains,
    enabled: open && showDomains,
    staleTime: 60_000,
  })
  const domainOptions = [
    "spoo.me",
    ...(domains.data?.items
      .filter((d) => d.status === "ACTIVE")
      .map((d) => d.fqdn) ?? []),
  ]

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent
        side="right"
        showCloseButton={!link}
        className="flex flex-col gap-0 overflow-hidden bg-background p-0 data-[side=right]:w-full data-[side=right]:sm:max-w-[680px]"
      >
        {!link ? (
          <>
            <SheetTitle className="sr-only">Link details</SheetTitle>
            <div className="p-6 font-mono text-muted-foreground/60 text-xs">
              loading…
            </div>
          </>
        ) : (
          <>
            <div
              className={cn(
                "shrink-0 border-border/60 border-b bg-muted px-6 pt-5 pb-4 transition-shadow duration-200 dark:bg-muted/40",
                collapsed && "shadow-[0_1px_3px_rgb(0_0_0/0.06)]"
              )}
            >
              <div className="flex items-center gap-3.5">
                <span className="flex size-12 shrink-0 items-center justify-center rounded-xl border border-border/60 bg-card">
                  <Favicon
                    domain={domainOf(link.long_url) || "spoo.me"}
                    className="size-6"
                  />
                </span>
                <div className="min-w-0 flex-1">
                  <SheetTitle className="flex items-center gap-1.5 text-left">
                    <span className="truncate font-medium font-mono text-[15px] text-foreground">
                      {(link.domain ?? "spoo.me") + "/" + link.alias}
                    </span>
                    <CopyButton
                      value={shortUrlOf(link)}
                      trackAs="copy_short_link"
                    />
                  </SheetTitle>
                  <p className="ph-no-capture mt-0.5 truncate text-muted-foreground text-sm">
                    {link.long_url}
                  </p>
                </div>
                <span className="flex shrink-0 items-center gap-1">
                  {link.status === "SCHEDULED" && link.starts_at != null ? (
                    <ScheduledState startsAt={link.starts_at} />
                  ) : (
                    <StatusPill status={link.status} />
                  )}
                  <LinkActions
                    key={link.id}
                    link={link}
                    onDeleted={() => onOpenChange(false)}
                  />
                  <SheetClose asChild>
                    <Button variant="ghost" size="icon-sm" aria-label="Close">
                      <X />
                    </Button>
                  </SheetClose>
                </span>
              </div>

              <div
                aria-hidden={collapsed}
                className={cn(
                  "grid transition-[grid-template-rows] duration-250 ease-[cubic-bezier(0.16,1,0.3,1)] motion-reduce:transition-none",
                  collapsed ? "grid-rows-[0fr]" : "grid-rows-[1fr]"
                )}
              >
                <div className="overflow-hidden">
                  <div
                    className={cn(
                      "pt-4 transition-[opacity,transform] duration-200 ease-[cubic-bezier(0.16,1,0.3,1)] motion-reduce:transition-none",
                      collapsed
                        ? "pointer-events-none -translate-y-2 scale-[0.98] opacity-0"
                        : "translate-y-0 scale-100 opacity-100"
                    )}
                  >
                    <div className="grid grid-cols-3 divide-x divide-border/60 rounded-xl border border-border/60 bg-card">
                      <div className="px-4 py-3">
                        <div className="text-[13px] text-muted-foreground">
                          Clicks
                        </div>
                        <div className="mt-1 font-medium font-mono text-foreground text-lg tabular-nums leading-7">
                          {formatCount(link.total_clicks)}
                        </div>
                      </div>
                      <div className="px-4 py-3">
                        <div className="text-[13px] text-muted-foreground">
                          Last click
                        </div>
                        <div className="mt-1 truncate text-foreground text-sm leading-7">
                          {formatWhen(link.last_click)}
                        </div>
                      </div>
                      <div className="px-4 py-3">
                        <div className="text-[13px] text-muted-foreground">
                          Created
                        </div>
                        <div className="mt-1 truncate text-foreground text-sm leading-7">
                          {formatWhen(link.created_at)}
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>

            <LinkSettingsForm
              key={link.id}
              link={link}
              domains={domainOptions}
              layout="sheet"
              onSaved={onSaved}
              onBodyScroll={handleBodyScroll}
            />
          </>
        )}
      </SheetContent>
    </Sheet>
  )
}
