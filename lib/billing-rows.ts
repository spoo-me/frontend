import type { BillingSummaryData, InvoiceStatus, PlanBlock } from "@/lib/api"
import { billingSummary } from "@/lib/billing-summary"
import { formatDate } from "@/lib/format"

export const UPGRADE_HREF = "/upgrade?from=plan&return=/dashboard/settings"

export const INVOICES_COLLAPSED = 5

/** Amount in minor units, shown as US$9 when whole and US$9.50 otherwise. */
export function formatMoney(
  amount: number,
  currency: string,
  opts: { fixed?: boolean } = {}
): string {
  const probe = new Intl.NumberFormat("en-GB", { style: "currency", currency })
  const digits = probe.resolvedOptions().maximumFractionDigits ?? 2
  const major = amount / 10 ** digits
  const whole = Number.isInteger(major) && !opts.fixed
  return new Intl.NumberFormat("en-GB", {
    style: "currency",
    currency,
    minimumFractionDigits: whole ? 0 : digits,
    maximumFractionDigits: whole ? 0 : digits,
  }).format(major)
}

const INVOICE_WORD: Record<InvoiceStatus, string> = {
  paid: "Paid",
  refunded: "Refunded",
  pending: "Pending",
  failed: "Failed",
}

export const invoiceStatusWord = (s: InvoiceStatus) => INVOICE_WORD[s]

export type BillingView =
  | { kind: "free" }
  | { kind: "lapsed"; title: string }
  | {
      kind: "pro"
      title: string
      founding: boolean
      detail: string | null
      nextPayment: string | null
      paymentMethod: { label: string; updateUrl: string | null } | null
      /** past_due with no hosted update link: the Paddle portal is the way. */
      updateViaPortal: boolean
      yearlyAction: "Switch to yearly" | "Renew for another year" | null
      renew: boolean
      cancel: { until: string } | null
      resume: boolean
      refund: boolean
    }

/** Pure: which billing rows and actions a plan block plus summary produce. */
export function billingView(
  plan: Pick<PlanBlock, "name" | "status" | "until" | "founding" | "kind">,
  data: BillingSummaryData,
  now: Date = new Date()
): BillingView {
  const base = billingSummary(plan)
  if (!base) return { kind: "free" }
  if (plan.status === "lapsed") return { kind: "lapsed", title: "Pro ended" }

  const recurring = plan.kind === "recurring"
  const cancelling =
    data.cancel_scheduled_for !== null || plan.status === "cancel_at_period_end"
  const price = data.price
    ? `${formatMoney(data.price.amount, data.price.currency)} a ${data.price.interval}`
    : null
  const detail = [price, base.next].filter(Boolean).join(" · ") || null

  const until = plan.until ?? data.cancel_scheduled_for ?? null
  const untilText = until ? formatDate(until) : null

  let nextPayment: string | null = null
  if (cancelling) nextPayment = "No further payments."
  else if (plan.kind === "prepaid" && plan.status === "active")
    nextPayment = untilText
      ? `Nothing is due. Your year ends ${untilText}.`
      : "Nothing is due."
  else if (recurring && data.next_payment)
    nextPayment = `${formatMoney(data.next_payment.amount, data.next_payment.currency, { fixed: true })} on ${formatDate(data.next_payment.date)}`

  const paymentMethod =
    recurring && (data.payment_method || data.update_payment_method_url)
      ? {
          label: data.payment_method?.label ?? "Payment method on file",
          updateUrl: data.update_payment_method_url,
        }
      : null

  const refundUntil = data.refund_eligible_until
  const cancellable =
    recurring &&
    !cancelling &&
    ["active", "past_due"].includes(plan.status ?? "")

  return {
    kind: "pro",
    title: base.title,
    founding: base.founding,
    detail,
    nextPayment,
    paymentMethod,
    updateViaPortal:
      plan.status === "past_due" && !data.update_payment_method_url,
    yearlyAction: cancelling ? null : base.yearlyAction,
    renew: plan.status === "grace",
    cancel: cancellable
      ? { until: untilText ?? "the end of this billing period" }
      : null,
    resume: recurring && cancelling,
    refund: refundUntil !== null && new Date(refundUntil) > now,
  }
}
