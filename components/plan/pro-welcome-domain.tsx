"use client"

import * as React from "react"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import {
  Check,
  ChevronDown,
  ChevronUp,
  Globe,
  Info,
  LoaderCircle,
  Plus,
} from "lucide-react"
import { toast } from "sonner"

import {
  createCustomDomain,
  listCustomDomains,
  SpooApiError,
  verifyCustomDomain,
  type CustomDomain,
  type DnsRecord,
} from "@/lib/api"
import { trackDomainAdded, trackDomainVerified } from "@/lib/analytics"
import { useLimit } from "@/hooks/use-entitlements"
import { CopyButton } from "@/components/dashboard/copy-button"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Skeleton } from "@/components/ui/skeleton"

const FQDN_RE =
  /^(?=.{4,253}$)([a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+(?:[a-z]{2,}|xn--[a-z0-9-]{2,})$/i

function normalizeFqdnInput(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .replace(/^https?:\/\//, "")
    .replace(/\/.*$/, "")
    .replace(/\.$/, "")
}

function DnsCopyCell({ value }: { value: string }) {
  return (
    <span className="flex min-w-0 items-center gap-1.5">
      <span className="truncate font-mono text-foreground text-xs">
        {value}
      </span>
      <CopyButton value={value} trackAs="copy_dns_record" />
    </span>
  )
}

function DnsRecordsBox({
  domain,
  verifying,
  verifyNote,
  onVerify,
}: {
  domain: CustomDomain
  verifying: boolean
  verifyNote: string | null
  onVerify: () => void
}) {
  const isVerified = domain.status === "ACTIVE"

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2.5">
          <span className="flex size-8 shrink-0 items-center justify-center rounded-lg border border-border/60 bg-muted/30">
            {isVerified ? (
              <Check className="size-4 text-live" />
            ) : (
              <Globe className="size-4 text-muted-foreground" />
            )}
          </span>
          <div className="min-w-0">
            <p className="truncate font-medium font-mono text-foreground text-sm">
              {domain.fqdn}
            </p>
            <p className="text-[13px] text-muted-foreground">
              {isVerified
                ? "Verified and ready for short links."
                : "Add the DNS record below at your provider, then verify."}
            </p>
          </div>
        </div>

        {!isVerified && (
          <Button
            type="button"
            variant="outline"
            disabled={verifying}
            onClick={onVerify}
          >
            {verifying && (
              <LoaderCircle
                className="size-3.5 animate-spin"
                data-icon="inline-start"
              />
            )}
            {verifying ? "Checking DNS" : "Verify DNS"}
          </Button>
        )}
      </div>

      {!isVerified && domain.dns_records.length > 0 && (
        <div className="overflow-hidden rounded-xl border border-border/80 bg-muted/30">
          <div className="hidden grid-cols-[56px_minmax(0,1fr)_minmax(0,1.2fr)] items-center gap-x-4 border-border/60 border-b bg-muted/35 px-4 py-2 text-[13px] text-muted-foreground sm:grid">
            <span>Type</span>
            <span>Name</span>
            <span>Value</span>
          </div>
          <div className="divide-y divide-border/60">
            {domain.dns_records.map((rec: DnsRecord) => (
              <div
                key={`${rec.type}:${rec.name}:${rec.value}`}
                className="grid grid-cols-[56px_minmax(0,1fr)] gap-x-4 gap-y-1.5 px-4 py-3 sm:grid-cols-[56px_minmax(0,1fr)_minmax(0,1.2fr)] sm:items-center"
              >
                <span className="self-center font-mono text-muted-foreground text-xs">
                  {rec.type}
                </span>
                <DnsCopyCell value={rec.name} />
                <span className="sm:hidden" aria-hidden />
                <DnsCopyCell value={rec.value} />
              </div>
            ))}
          </div>
        </div>
      )}

      {!isVerified && verifyNote && (
        <div
          role="status"
          className="flex items-start gap-2.5 rounded-xl border border-border/60 bg-muted/25 p-3.5"
        >
          <Info className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
          <div className="space-y-0.5 text-[13px] leading-relaxed">
            <p className="font-medium text-foreground">
              DNS records not detected yet
            </p>
            <p className="text-muted-foreground">{verifyNote}</p>
          </div>
        </div>
      )}

      {!isVerified && domain.setup_notes.length > 0 && (
        <ul className="space-y-1 text-[13px] text-muted-foreground">
          {domain.setup_notes.map((note) => (
            <li key={note}>{note}</li>
          ))}
        </ul>
      )}
    </div>
  )
}

export function ProWelcomeDomainStep({
  onDirtyChange,
}: {
  onDirtyChange?: (dirty: boolean) => void
} = {}) {
  const queryClient = useQueryClient()
  const domainLimit = useLimit("custom_domains_max")
  const domainsQuery = useQuery({
    queryKey: ["domains"],
    queryFn: listCustomDomains,
  })

  const items = domainsQuery.data?.items ?? []
  const [fqdn, setFqdn] = React.useState("")
  const [error, setError] = React.useState<string | null>(null)
  const [addingAnother, setAddingAnother] = React.useState(false)
  const [focusedDomain, setFocusedDomain] = React.useState<CustomDomain | null>(
    null
  )
  const [expandedId, setExpandedId] = React.useState<string | null>(null)
  const [verifyNotes, setVerifyNotes] = React.useState<Record<string, string>>(
    {}
  )
  const [verifyingIds, setVerifyingIds] = React.useState<ReadonlySet<string>>(
    () => new Set()
  )

  const normalized = normalizeFqdnInput(fqdn)
  const valid = FQDN_RE.test(normalized)

  const atLimit =
    !domainLimit.unlimited &&
    domainLimit.max > 0 &&
    items.length >= domainLimit.max

  React.useEffect(() => {
    onDirtyChange?.(fqdn.trim().length > 0)
  }, [fqdn, onDirtyChange])

  React.useEffect(() => {
    return () => onDirtyChange?.(false)
  }, [onDirtyChange])

  const create = useMutation({
    mutationFn: (host: string) => createCustomDomain(host),
    onSuccess: (dom) => {
      trackDomainAdded()
      queryClient.setQueryData<{ items: CustomDomain[]; total: number }>(
        ["domains"],
        (old) =>
          old
            ? {
                items: old.items.some((d) => d.id === dom.id)
                  ? old.items.map((d) => (d.id === dom.id ? dom : d))
                  : [...old.items, dom],
                total: old.items.some((d) => d.id === dom.id)
                  ? old.total
                  : old.total + 1,
              }
            : { items: [dom], total: 1 }
      )
      void queryClient.invalidateQueries({ queryKey: ["domains"] })
      void queryClient.invalidateQueries({ queryKey: ["entitlements"] })
      setFqdn("")
      setError(null)
      setAddingAnother(false)
      setFocusedDomain(dom)
      setExpandedId(dom.id)
    },
    onError: (err) => {
      if (err instanceof SpooApiError && err.status === 409) {
        setError("That domain is already registered.")
      } else if (err instanceof SpooApiError) {
        setError(err.message)
      } else {
        setError("Couldn't register the domain. Check your connection.")
      }
    },
  })

  const verify = useMutation({
    mutationFn: (id: string) => verifyCustomDomain(id),
    onMutate: (id) => {
      setVerifyingIds((prev) => {
        const next = new Set(prev)
        next.add(id)
        return next
      })
    },
    onSuccess: (next, id) => {
      const cached = queryClient.getQueryData<{
        items: CustomDomain[]
        total: number
      }>(["domains"])
      const prev =
        cached?.items.find((d) => d.id === id) ??
        items.find((d) => d.id === id) ??
        focusedDomain
      if (next.status === "ACTIVE" && prev?.status !== "ACTIVE") {
        trackDomainVerified(
          next.created_at
            ? Math.max(
                0,
                Math.round(
                  (Date.now() - new Date(next.created_at).getTime()) /
                    86_400_000
                )
              )
            : null
        )
      }
      queryClient.setQueryData<{ items: CustomDomain[]; total: number }>(
        ["domains"],
        (old) =>
          old
            ? {
                ...old,
                items: old.items.map((d) => (d.id === id ? next : d)),
              }
            : old
      )
      void queryClient.invalidateQueries({ queryKey: ["domains"] })
      setFocusedDomain((cur) => (cur?.id === id ? next : cur))
      if (next.status === "ACTIVE") {
        setVerifyNotes((prevNotes) => {
          const copy = { ...prevNotes }
          delete copy[id]
          return copy
        })
        toast.success(`${next.fqdn} is verified`)
      } else {
        setVerifyNotes((prevNotes) => ({
          ...prevNotes,
          [id]:
            next.last_verification_error ||
            "DNS changes can take a few minutes to propagate. You can continue setup now and verification will complete in the background.",
        }))
      }
    },
    onError: (err) => {
      toast.error(
        err instanceof SpooApiError ? err.message : "Couldn't check DNS."
      )
    },
    onSettled: (_data, _err, id) => {
      setVerifyingIds((prev) => {
        if (!prev.has(id)) return prev
        const next = new Set(prev)
        next.delete(id)
        return next
      })
    },
  })

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    if (!normalized || create.isPending) return
    if (!valid) {
      setError("Enter a valid domain like go.yourdomain.com.")
      return
    }
    setError(null)
    create.mutate(normalized)
  }

  if (domainsQuery.isPending) {
    return (
      <div className="space-y-3 pt-2">
        <Skeleton className="h-10 w-full rounded-lg" />
        <Skeleton className="h-24 w-full rounded-xl" />
      </div>
    )
  }

  if (domainsQuery.isError) {
    return (
      <div
        role="alert"
        className="flex flex-col items-start gap-3 rounded-xl border border-border/60 bg-muted/25 p-4"
      >
        <p className="text-[13px] text-muted-foreground leading-relaxed">
          Couldn&apos;t load your custom domains. Check your connection and try
          again.
        </p>
        <Button
          type="button"
          variant="outline"
          disabled={domainsQuery.isFetching}
          onClick={() => void domainsQuery.refetch()}
        >
          {domainsQuery.isFetching && (
            <LoaderCircle
              className="size-3.5 animate-spin"
              data-icon="inline-start"
            />
          )}
          Retry
        </Button>
      </div>
    )
  }

  // Newly added domain view (with immediate DNS records & verify button).
  if (focusedDomain && items.length <= 1 && !addingAnother) {
    const liveDomain =
      items.find((d) => d.id === focusedDomain.id) ?? focusedDomain
    return (
      <div className="space-y-4">
        <div className="rounded-xl border border-border/60 bg-muted/15 p-4 sm:p-5">
          <DnsRecordsBox
            domain={liveDomain}
            verifying={verifyingIds.has(liveDomain.id)}
            verifyNote={
              verifyNotes[liveDomain.id] ??
              liveDomain.last_verification_error ??
              null
            }
            onVerify={() => verify.mutate(liveDomain.id)}
          />
        </div>
        {liveDomain.status === "ACTIVE" && !atLimit && (
          <Button
            type="button"
            variant="outline"
            onClick={() => setAddingAnother(true)}
          >
            <Plus data-icon="inline-start" />
            Add another domain
          </Button>
        )}
      </div>
    )
  }

  const showAddForm = items.length === 0 || addingAnother

  return (
    <div className="space-y-5">
      {items.length > 0 && (
        <div className="divide-y divide-border/60 overflow-hidden rounded-xl border border-border/80 bg-muted/30">
          {items.map((dom) => {
            const isVerified = dom.status === "ACTIVE"
            const isPending =
              dom.status === "PENDING" || dom.status === "VERIFYING"
            const expanded = expandedId === dom.id

            return (
              <div key={dom.id} className="px-4 py-3.5">
                <div className="flex items-center justify-between gap-3">
                  <div className="flex min-w-0 items-center gap-2.5">
                    <Globe
                      className="size-4 shrink-0 text-muted-foreground"
                      strokeWidth={1.75}
                    />
                    <span className="truncate font-medium font-mono text-foreground text-sm">
                      {dom.fqdn}
                    </span>
                  </div>

                  <div className="flex shrink-0 items-center gap-3">
                    {isVerified ? (
                      <span className="inline-flex items-center gap-1.5 text-[13px] text-muted-foreground">
                        <Check className="size-3.5 text-live" />
                        Verified
                      </span>
                    ) : (
                      <span className="text-[13px] text-muted-foreground">
                        {isPending ? "Awaiting DNS" : dom.status.toLowerCase()}
                      </span>
                    )}

                    {isPending && (
                      <button
                        type="button"
                        onClick={() => setExpandedId(expanded ? null : dom.id)}
                        className="inline-flex items-center gap-1 text-[13px] text-foreground underline-offset-4 transition-colors hover:text-foreground/80 hover:underline"
                      >
                        DNS
                        {expanded ? (
                          <ChevronUp className="size-3.5" />
                        ) : (
                          <ChevronDown className="size-3.5" />
                        )}
                      </button>
                    )}
                  </div>
                </div>

                {expanded && isPending && (
                  <div className="mt-4 border-border/60 border-t pt-4">
                    <DnsRecordsBox
                      domain={dom}
                      verifying={verifyingIds.has(dom.id)}
                      verifyNote={
                        verifyNotes[dom.id] ??
                        dom.last_verification_error ??
                        null
                      }
                      onVerify={() => verify.mutate(dom.id)}
                    />
                  </div>
                )}
              </div>
            )
          })}
        </div>
      )}

      {showAddForm ? (
        <form onSubmit={handleSubmit} className="space-y-2.5">
          <label
            htmlFor="pro-welcome-fqdn"
            className="block font-medium text-[13px] text-foreground"
          >
            {items.length > 0 ? "Add another domain" : "Domain"}
          </label>
          <div className="flex flex-col gap-2 sm:flex-row">
            <Input
              id="pro-welcome-fqdn"
              value={fqdn}
              onChange={(e) => {
                setFqdn(e.target.value)
                setError(null)
              }}
              placeholder="go.yourdomain.com"
              autoComplete="off"
              spellCheck={false}
              className="flex-1 font-mono text-sm"
            />
            <Button
              type="submit"
              disabled={!normalized || create.isPending}
              className="shrink-0"
            >
              {create.isPending && (
                <LoaderCircle
                  className="size-3.5 animate-spin"
                  data-icon="inline-start"
                />
              )}
              {create.isPending ? "Adding" : "Add domain"}
            </Button>
          </div>
          {error ? (
            <p role="alert" className="text-[13px] text-destructive">
              {error}
            </p>
          ) : (
            <p className="text-[13px] text-muted-foreground">
              A subdomain like{" "}
              <span className="font-mono text-foreground/80 text-xs">
                go.yourdomain.com
              </span>{" "}
              works best; apex domains work too.
            </p>
          )}
          {items.length > 0 && (
            <button
              type="button"
              onClick={() => {
                setAddingAnother(false)
                setError(null)
              }}
              className="text-[13px] text-muted-foreground transition-colors hover:text-foreground"
            >
              Cancel
            </button>
          )}
        </form>
      ) : (
        !atLimit && (
          <Button
            type="button"
            variant="outline"
            onClick={() => setAddingAnother(true)}
          >
            <Plus data-icon="inline-start" />
            Add another domain
          </Button>
        )
      )}
    </div>
  )
}
