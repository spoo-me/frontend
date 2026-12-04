"use client"

import * as React from "react"
import Link from "next/link"
import { useMutation, useQueryClient } from "@tanstack/react-query"
import { ArrowUpRight, CalendarRange, CircleX, Undo2 } from "lucide-react"
import { toast } from "sonner"

import {
  cancelSubscription,
  createInvoiceDownload,
  requestRefund,
  resumeSubscription,
  SpooApiError,
  type Invoice,
  type LimitName,
} from "@/lib/api"
import {
  billingView,
  formatMoney,
  INVOICES_COLLAPSED,
  invoiceStatusWord,
  UPGRADE_HREF,
  type BillingView,
} from "@/lib/billing-rows"
import { YEARLY_HREF } from "@/lib/billing-summary"
import { formatDate } from "@/lib/format"
import { billingKey, useBillingSummary, useInvoices } from "@/hooks/use-billing"
import { useEntitlements, useLimit, usePlan } from "@/hooks/use-entitlements"
import { useAuth } from "@/components/auth/auth-context"
import { Row } from "@/components/dashboard/settings-row"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Skeleton } from "@/components/ui/skeleton"
import { Textarea } from "@/components/ui/textarea"
import { PortalButton } from "./plan-banner"

const message = (err: unknown, fallback: string) =>
  err instanceof SpooApiError ? err.message : fallback

const BLUE_HOVER =
  "hover:border-(--chart-blue)/40 hover:bg-(--chart-blue)/5 hover:text-(--chart-blue) dark:hover:border-(--chart-blue)/40 dark:hover:bg-(--chart-blue)/10"

function useRefreshBilling() {
  const queryClient = useQueryClient()
  const { user } = useAuth()
  const { refresh } = useEntitlements()
  return React.useCallback(
    () =>
      Promise.all([
        queryClient.invalidateQueries({
          queryKey: billingKey(user?.id ?? null),
        }),
        refresh(),
      ]),
    [queryClient, user?.id, refresh]
  )
}

function UpgradeLink({ children }: { children: React.ReactNode }) {
  return (
    <Button variant="outline" size="sm" asChild>
      <Link href={UPGRADE_HREF}>
        {children}
        <ArrowUpRight className="size-3.5" />
      </Link>
    </Button>
  )
}

function LoadingRows() {
  return (
    <>
      {[0, 1, 2].map((i) => (
        <div key={i} className="flex flex-col gap-1.5 px-5 py-4">
          <Skeleton className="h-5 w-32" />
          <Skeleton className="h-4 w-56" />
        </div>
      ))}
    </>
  )
}

/**
 * The settings billing section: plan and price, what is due next, the card,
 * invoices, plan changes, refunds and the Paddle console. Free accounts get
 * one row and never fetch billing data.
 */
export function BillingRows() {
  const plan = usePlan()
  const hasBilling =
    plan !== null && plan.name === "pro" && plan.status !== "lapsed"
  const summaryQ = useBillingSummary(hasBilling)
  const invoicesQ = useInvoices(hasBilling)

  if (!plan || plan.name === "selfhost") return null

  if (plan.status === "lapsed") {
    return (
      <>
        <Row label="Pro ended">
          <UpgradeLink>Upgrade to Pro</UpgradeLink>
        </Row>
        <Usage />
      </>
    )
  }

  if (plan.name !== "pro") {
    return (
      <>
        <Row label="Free">
          <UpgradeLink>Upgrade to Pro</UpgradeLink>
        </Row>
        <Usage />
      </>
    )
  }

  if (summaryQ.isPending) return <LoadingRows />
  if (summaryQ.isError)
    return (
      <Row
        label={
          <span className="font-normal text-muted-foreground">
            Couldn&apos;t load billing details.
          </span>
        }
      >
        <Button variant="outline" size="sm" onClick={() => summaryQ.refetch()}>
          Retry
        </Button>
      </Row>
    )

  const view = billingView(plan, summaryQ.data)
  if (view.kind !== "pro") return null
  return (
    <ProRows
      view={view}
      invoices={invoicesQ}
      hasPortal={summaryQ.data.kind !== null}
    />
  )
}

type ProView = Extract<BillingView, { kind: "pro" }>

function ProRows({
  view,
  invoices,
  hasPortal,
}: {
  view: ProView
  invoices: ReturnType<typeof useInvoices>
  hasPortal: boolean
}) {
  const showChanges =
    view.yearlyAction || view.renew || view.cancel || view.resume
  return (
    <>
      <Row
        label={
          <>
            {view.title}
            {view.founding && (
              <span className="font-normal text-muted-foreground">
                founding member
              </span>
            )}
          </>
        }
        description={view.detail}
      />

      <Usage />

      {view.nextPayment && (
        <Row label="Next payment" description={view.nextPayment} />
      )}

      {view.paymentMethod && (
        <Row label="Payment method" description={view.paymentMethod.label}>
          {view.paymentMethod.updateUrl ? (
            <Button variant="outline" size="sm" asChild>
              <a
                href={view.paymentMethod.updateUrl}
                target="_blank"
                rel="noopener noreferrer"
              >
                Update
                <ArrowUpRight className="size-3.5 text-muted-foreground" />
              </a>
            </Button>
          ) : view.updateViaPortal ? (
            <PortalButton size="sm">Update payment method</PortalButton>
          ) : null}
        </Row>
      )}

      <InvoiceList query={invoices} />

      {showChanges && (
        <Row label="Plan changes">
          {view.renew && <UpgradeLink>Renew</UpgradeLink>}
          {view.yearlyAction && (
            <Button variant="outline" size="sm" asChild>
              <Link href={YEARLY_HREF}>
                <CalendarRange className="size-3.5" />
                {view.yearlyAction}
              </Link>
            </Button>
          )}
          {view.cancel && <CancelButton until={view.cancel.until} />}
          {view.resume && <ResumeButton />}
        </Row>
      )}

      {view.refund && (
        <Row
          label="Refund"
          description="Within 14 days of a payment you can ask for a refund."
        >
          <RefundButton />
        </Row>
      )}

      {hasPortal && (
        <Row
          label="Paddle billing console"
          description="Billing details, tax ID and everything else."
        >
          <PortalButton size="sm">Open Paddle</PortalButton>
        </Row>
      )}
    </>
  )
}

/** The counted limits a plan change moves. API keys are the same on every plan, so they stay on their own page. */
const PLAN_LIMITS: { limit: LimitName; label: string }[] = [
  { limit: "custom_domains_max", label: "Custom domains" },
  { limit: "webhook_endpoints_max", label: "Webhook endpoints" },
]

function Usage() {
  return (
    <div className="px-5 py-4">
      <div className="font-medium text-foreground text-sm">Usage</div>
      <ul className="mt-2 flex flex-col gap-2">
        {PLAN_LIMITS.map((l) => (
          <UsageItem key={l.limit} {...l} />
        ))}
      </ul>
    </div>
  )
}

function UsageItem({ limit, label }: { limit: LimitName; label: string }) {
  const view = useLimit(limit)
  const share = view.max > 0 ? Math.min(1, view.used / view.max) : 0
  return (
    <li className="flex items-center gap-3 text-[13px]">
      <span className="min-w-0 flex-1 text-muted-foreground">{label}</span>
      {view.max > 0 && (
        <span className="h-1 w-24 overflow-hidden rounded-full bg-foreground/10">
          <span
            className="block h-full rounded-full bg-foreground/70"
            style={{ width: `${share * 100}%` }}
          />
        </span>
      )}
      <span className="min-w-20 shrink-0 text-right text-foreground tabular-nums">
        {view.unlimited
          ? "Unlimited"
          : view.max > 0
            ? `${view.used} / ${view.max}`
            : view.used > 0
              ? `${view.used} · Pro only`
              : "Pro only"}
      </span>
    </li>
  )
}

function InvoiceList({ query }: { query: ReturnType<typeof useInvoices> }) {
  const [all, setAll] = React.useState(false)
  const rows = query.data ?? []
  const shown = all ? rows : rows.slice(0, INVOICES_COLLAPSED)

  return (
    <div className="px-5 py-4">
      <div className="font-medium text-foreground text-sm">Invoices</div>
      {query.isPending ? (
        <div className="mt-2 flex flex-col gap-2">
          <Skeleton className="h-7 w-full" />
          <Skeleton className="h-7 w-full" />
        </div>
      ) : query.isError ? (
        <div className="mt-1 flex items-center justify-between gap-3 text-[13px] text-muted-foreground">
          Couldn&apos;t load invoices.
          <Button variant="outline" size="sm" onClick={() => query.refetch()}>
            Retry
          </Button>
        </div>
      ) : rows.length === 0 ? (
        <p className="mt-1 text-[13px] text-muted-foreground">
          No payments yet.
        </p>
      ) : (
        <>
          <ul className="mt-2 divide-y divide-border/60">
            {shown.map((inv) => (
              <InvoiceItem key={inv.id} invoice={inv} />
            ))}
          </ul>
          {rows.length > INVOICES_COLLAPSED && (
            <Button
              variant="ghost"
              size="sm"
              className="mt-2"
              onClick={() => setAll((v) => !v)}
            >
              {all ? "Show fewer" : "Show all"}
            </Button>
          )}
        </>
      )}
    </div>
  )
}

function InvoiceItem({ invoice }: { invoice: Invoice }) {
  const download = useMutation({
    mutationFn: () => createInvoiceDownload(invoice.id),
    onSuccess: ({ url }) => {
      window.open(url, "_blank", "noopener,noreferrer")
    },
    onError: (err) =>
      toast.error(message(err, "Couldn't download this invoice.")),
  })
  return (
    <li className="flex items-center gap-3 py-1.5 text-[13px]">
      <span className="w-24 shrink-0 text-muted-foreground">
        {formatDate(invoice.date)}
      </span>
      <span className="min-w-0 flex-1 truncate text-foreground">
        {invoice.description}
      </span>
      <span className="shrink-0 text-foreground tabular-nums">
        {formatMoney(invoice.amount, invoice.currency, { fixed: true })}
      </span>
      <span className="hidden w-16 shrink-0 text-muted-foreground sm:block">
        {invoiceStatusWord(invoice.status)}
      </span>
      <Button
        variant="ghost"
        size="sm"
        disabled={download.isPending}
        onClick={() => download.mutate()}
      >
        {download.isPending ? "Opening" : "Download"}
      </Button>
    </li>
  )
}

function CancelButton({ until }: { until: string }) {
  const [open, setOpen] = React.useState(false)
  const refresh = useRefreshBilling()
  const cancel = useMutation({
    mutationFn: cancelSubscription,
    onSuccess: async () => {
      await refresh()
      setOpen(false)
      toast.success(`Cancelled. You keep Pro until ${until}.`)
    },
    onError: (err) =>
      toast.error(message(err, "Couldn't cancel the subscription.")),
  })
  return (
    <>
      <Button
        variant="outline"
        size="sm"
        className="hover:border-destructive/40 hover:bg-destructive/5 hover:text-destructive dark:hover:border-destructive/40 dark:hover:bg-destructive/10"
        onClick={() => setOpen(true)}
      >
        <CircleX className="size-3.5" />
        Cancel subscription
      </Button>
      <Dialog open={open} onOpenChange={(o) => !cancel.isPending && setOpen(o)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Cancel your subscription?</DialogTitle>
            <DialogDescription>
              You keep Pro until {until}. Nothing is charged after that.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button
              variant="outline"
              disabled={cancel.isPending}
              onClick={() => setOpen(false)}
            >
              Keep Pro
            </Button>
            <Button
              variant="destructive"
              disabled={cancel.isPending}
              onClick={() => cancel.mutate()}
            >
              {cancel.isPending ? "Cancelling" : "Cancel subscription"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  )
}

function ResumeButton() {
  const refresh = useRefreshBilling()
  const resume = useMutation({
    mutationFn: resumeSubscription,
    onSuccess: async () => {
      await refresh()
      toast.success("Cancellation undone. Pro renews as before.")
    },
    onError: (err) =>
      toast.error(message(err, "Couldn't undo the cancellation.")),
  })
  return (
    <Button
      variant="outline"
      size="sm"
      className={BLUE_HOVER}
      disabled={resume.isPending}
      onClick={() => resume.mutate()}
    >
      <Undo2 className="size-3.5" />
      {resume.isPending ? "Undoing" : "Undo cancellation"}
    </Button>
  )
}

function RefundButton() {
  const [open, setOpen] = React.useState(false)
  const [reason, setReason] = React.useState("")
  const refresh = useRefreshBilling()
  const send = useMutation({
    mutationFn: () => requestRefund(reason.trim() || null),
    onSuccess: () => {
      setOpen(false)
      setReason("")
      toast.success("Request sent. We will reply to your account email.")
    },
    onError: async (err) => {
      toast.error(message(err, "Couldn't send the request."))
      if (err instanceof SpooApiError && err.code === "refund_window_closed") {
        setOpen(false)
        await refresh()
      }
    },
  })
  return (
    <>
      <Button
        variant="outline"
        size="sm"
        className={BLUE_HOVER}
        onClick={() => setOpen(true)}
      >
        Request refund
      </Button>
      <Dialog open={open} onOpenChange={(o) => !send.isPending && setOpen(o)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Request a refund</DialogTitle>
            <DialogDescription>
              Tell us why if you like. We read every request.
            </DialogDescription>
          </DialogHeader>
          <Textarea
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            maxLength={1000}
            placeholder="Reason (optional)"
            aria-label="Reason"
            disabled={send.isPending}
          />
          <DialogFooter>
            <Button
              variant="outline"
              disabled={send.isPending}
              onClick={() => setOpen(false)}
            >
              Cancel
            </Button>
            <Button disabled={send.isPending} onClick={() => send.mutate()}>
              {send.isPending ? "Sending" : "Send request"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  )
}
