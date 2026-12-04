"use client"

import * as React from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { ChevronRight, Crown, Globe } from "lucide-react"
import { motion } from "motion/react"
import { toast } from "sonner"

import { trackDomainAdded } from "@/lib/analytics"
import { useEntitlements } from "@/hooks/use-entitlements"
import { useFeatureGuard } from "@/hooks/use-features"
import { createCustomDomain, listCustomDomains, SpooApiError } from "@/lib/api"
import { formatWhen } from "@/lib/format"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Skeleton } from "@/components/ui/skeleton"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Panel } from "@/components/dashboard/section"
import { LimitUsage, Limited } from "@/components/plan/limited"
import { StatusPill } from "@/components/dashboard/status-pill"
import { PageHeader } from "@/components/dashboard/page-header"
import { PRO_BUTTON } from "@/components/plan/pro-mark"
import { FEATURE_COPY } from "@/lib/entitlements/copy"

export default function DomainsPage() {
  const router = useRouter()
  const domainsState = useFeatureGuard("custom_domains", () =>
    router.replace("/dashboard")
  )
  const { settled } = useEntitlements()
  const domainsCanList = domainsState !== "hidden"
  const queryClient = useQueryClient()
  const [addOpen, setAddOpen] = React.useState(false)
  const [fqdn, setFqdn] = React.useState("")
  const [error, setError] = React.useState<string | null>(null)

  const domains = useQuery({
    queryKey: ["domains"],
    queryFn: listCustomDomains,
    enabled: domainsCanList,
  })

  const create = useMutation({
    mutationFn: () => createCustomDomain(fqdn.trim().toLowerCase()),
    onSuccess: (dom) => {
      trackDomainAdded()
      queryClient.invalidateQueries({ queryKey: ["domains"] })
      queryClient.invalidateQueries({ queryKey: ["entitlements"] })
      setAddOpen(false)
      setFqdn("")
      toast.success("Domain registered", { description: dom.fqdn })
      router.push(`/dashboard/domains/${dom.id}`)
    },
    onError: (err) => {
      setError(
        err instanceof SpooApiError
          ? err.message
          : "Couldn't register the domain"
      )
    },
  })

  const items = domains.data?.items ?? []

  return (
    <div className="mx-auto w-full max-w-4xl">
      <PageHeader
        title="Domains"
        description={
          <>
            Serve short links from your own domain, with per-domain routing.
            <LimitUsage limit="custom_domains_max" noun="domains" />
          </>
        }
        action={
          items.length > 0 && (
            <Limited
              limit="custom_domains_max"
              feature="custom_domains"
              onAdd={() => setAddOpen(true)}
            >
              Add domain
            </Limited>
          )
        }
      />

      <Panel className="mt-6">
        {!settled || (domainsCanList && domains.isPending) ? (
          <div className="space-y-3 p-4">
            <Skeleton className="h-12 w-full" />
            <Skeleton className="h-12 w-full" />
          </div>
        ) : domainsState === "locked" && items.length === 0 ? (
          <LockedView />
        ) : !items.length ? (
          <div className="flex flex-col items-center justify-center gap-3 py-10">
            <span className="text-[13px] text-muted-foreground">
              No custom domains yet.
            </span>
            <Limited
              limit="custom_domains_max"
              feature="custom_domains"
              onAdd={() => setAddOpen(true)}
            >
              Add your first domain
            </Limited>
          </div>
        ) : (
          <ul className="divide-y divide-border/60">
            {items.map((dom, i) => (
              <motion.li
                key={dom.id}
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{
                  duration: 0.25,
                  ease: [0.16, 1, 0.3, 1],
                  delay: i * 0.04,
                }}
              >
                <Link
                  href={`/dashboard/domains/${dom.id}`}
                  className="flex items-center gap-3 px-4 py-3 transition-colors duration-150 hover:bg-accent/40"
                >
                  <DomainRow
                    fqdn={dom.fqdn}
                    status={dom.status}
                    meta={
                      dom.status === "ACTIVE"
                        ? `verified ${formatWhen(dom.last_verified_at)}`
                        : `added ${formatWhen(dom.created_at)}`
                    }
                  />
                </Link>
              </motion.li>
            ))}
          </ul>
        )}
      </Panel>

      <Dialog
        open={addOpen}
        onOpenChange={(v) => {
          setAddOpen(v)
          setError(null)
        }}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Add a custom domain</DialogTitle>
            <DialogDescription>
              A subdomain works best, like go.yourdomain.com. You&apos;ll point
              DNS at spoo.me in the next step.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-1.5">
            <Input
              autoFocus
              aria-label="Domain"
              value={fqdn}
              onChange={(e) => {
                setFqdn(e.target.value)
                setError(null)
              }}
              onKeyDown={(e) => {
                if (e.key === "Enter" && fqdn.trim()) create.mutate()
              }}
              placeholder="go.yourdomain.com"
              spellCheck={false}
              className="font-mono text-xs"
            />
            {error && <p className="text-destructive text-xs">{error}</p>}
          </div>
          <DialogFooter>
            <Button
              disabled={!fqdn.trim() || create.isPending}
              onClick={() => create.mutate()}
            >
              {create.isPending ? "Registering…" : "Register domain"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}

function DomainRow({
  fqdn,
  status,
  meta,
}: {
  fqdn: string
  status: string
  meta: string
}) {
  return (
    <>
      <span className="flex size-9 shrink-0 items-center justify-center rounded-lg border border-border/60 bg-muted/30">
        <Globe className="size-4 text-muted-foreground" strokeWidth={1.75} />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate font-medium font-mono text-foreground text-sm">
          {fqdn}
        </span>
        <span className="mt-0.5 block text-[13px] text-muted-foreground">
          {meta}
        </span>
      </span>
      <StatusPill status={status} kind="domain" explain />
      <ChevronRight className="size-4 text-muted-foreground/50" />
    </>
  )
}

const SAMPLE_DOMAINS = [
  { fqdn: "go.acme.dev", status: "ACTIVE", meta: "verified 2 hours ago" },
  { fqdn: "links.acmeshop.com", status: "ACTIVE", meta: "verified yesterday" },
  { fqdn: "l.acme.studio", status: "PENDING", meta: "added 3 minutes ago" },
  { fqdn: "share.acme.dev", status: "ACTIVE", meta: "verified Nov 28" },
]

const DOMAINS_COPY = FEATURE_COPY.custom_domains

/** Free accounts see what the page holds on Pro, fading into the offer. */
function LockedView() {
  return (
    <>
      <ul
        aria-hidden
        className="pointer-events-none select-none divide-y divide-border/60 [mask-image:linear-gradient(to_bottom,black_20%,transparent_95%)]"
      >
        {SAMPLE_DOMAINS.map((d) => (
          <li key={d.fqdn} className="flex items-center gap-3 px-4 py-3">
            <DomainRow {...d} />
          </li>
        ))}
      </ul>
      <div className="flex flex-col items-center px-6 pt-4 pb-10 text-center">
        <span className="mb-3 flex size-9 items-center justify-center rounded-lg border border-border/60 bg-card shadow-[inset_0_1px_0_rgba(255,255,255,0.04)]">
          <Globe className="size-4 text-foreground" strokeWidth={1.75} />
        </span>
        <span className="font-medium text-[15px] text-foreground">
          {DOMAINS_COPY.title}
        </span>
        <span className="mt-1 max-w-sm text-[13px] text-muted-foreground">
          {DOMAINS_COPY.blurb}
        </span>
        <Button asChild className={`mt-4 ${PRO_BUTTON}`}>
          <Link href="/upgrade?from=custom_domains&return=/dashboard/domains">
            <Crown data-icon="inline-start" />
            Upgrade to Pro
          </Link>
        </Button>
      </div>
    </>
  )
}
