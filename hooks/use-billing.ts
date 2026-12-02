"use client"

import { useQuery } from "@tanstack/react-query"

import { getBillingSummary, getInvoices } from "@/lib/api"
import { useAuth } from "@/components/auth/auth-context"

export const billingKey = (userId: string | null) =>
  ["billing", userId] as const

export function useBillingSummary(enabled: boolean) {
  const { user } = useAuth()
  const userId = user?.id ?? null
  return useQuery({
    queryKey: [...billingKey(userId), "summary"],
    queryFn: getBillingSummary,
    enabled: enabled && userId !== null,
    staleTime: 60_000,
  })
}

export function useInvoices(enabled: boolean) {
  const { user } = useAuth()
  const userId = user?.id ?? null
  return useQuery({
    queryKey: [...billingKey(userId), "invoices"],
    queryFn: getInvoices,
    enabled: enabled && userId !== null,
    staleTime: 60_000,
  })
}
