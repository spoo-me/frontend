import { authedFetch, jsonInit, parse } from "./client"
import type { PlanStatus } from "./entitlements"

export type BillingPrice = {
  amount: number
  currency: string
  interval: "month" | "year"
}

export type BillingSummaryData = {
  kind: "recurring" | "prepaid" | null
  status: PlanStatus | null
  price: BillingPrice | null
  next_payment: { amount: number; currency: string; date: string } | null
  payment_method: { kind: "card" | "paypal" | "other"; label: string } | null
  cancel_scheduled_for: string | null
  update_payment_method_url: string | null
  refund_eligible_until: string | null
}

export type InvoiceStatus = "paid" | "refunded" | "pending" | "failed"

export type Invoice = {
  id: string
  date: string | null
  amount: number
  currency: string
  status: InvoiceStatus
  description: string
}

export function getBillingSummary() {
  return authedFetch("/api/v1/billing/summary", { method: "GET" }).then((r) =>
    parse<BillingSummaryData>(r)
  )
}

export function getInvoices() {
  return authedFetch("/api/v1/billing/invoices", { method: "GET" })
    .then((r) => parse<{ invoices: Invoice[] }>(r))
    .then((b) => b.invoices)
}

export function createInvoiceDownload(id: string) {
  return authedFetch(
    `/api/v1/billing/invoices/${encodeURIComponent(id)}/download`,
    { method: "POST" }
  ).then((r) => parse<{ url: string }>(r))
}

/** 409 not_cancellable when there is nothing to cancel. */
export function cancelSubscription() {
  return authedFetch("/api/v1/billing/cancel", { method: "POST" }).then((r) =>
    parse<{ cancel_scheduled_for: string }>(r)
  )
}

/** 409 nothing_to_resume when no cancellation is scheduled. */
export function resumeSubscription() {
  return authedFetch("/api/v1/billing/resume", { method: "POST" }).then((r) => {
    if (!r.ok) return parse<never>(r)
    return undefined
  })
}

/** 202 on success, 409 refund_window_closed outside the window. */
export function requestRefund(reason: string | null) {
  return authedFetch(
    "/api/v1/billing/refund-request",
    jsonInit("POST", { reason })
  ).then((r) => {
    if (!r.ok) return parse<never>(r)
    return undefined
  })
}
