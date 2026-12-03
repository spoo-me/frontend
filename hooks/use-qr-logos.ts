"use client"

import {
  useMutation,
  useQueries,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query"

import { addQrLogo, deleteQrLogo, listQrLogos, type QrLogo } from "@/lib/api"
import { useAuth } from "@/components/auth/auth-context"

const KEY = ["qr-logos"] as const

/** Reads an image into a data URI: the renderer never fetches, so
    previews, downloads and copies all carry the same self-contained image. */
async function toDataUri(url: string): Promise<string> {
  const res = await fetch(url)
  if (!res.ok) throw new Error(`logo fetch ${res.status}`)
  const blob = await res.blob()
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result))
    reader.onerror = () => reject(reader.error)
    reader.readAsDataURL(blob)
  })
}

export type LoadedQrLogo = QrLogo & { src?: string }

/** The account's uploaded QR logos, each with its image ready to draw.
    Signed out there are none. */
export function useQrLogos() {
  const { user } = useAuth()
  const queryClient = useQueryClient()
  const q = useQuery({
    queryKey: KEY,
    queryFn: listQrLogos,
    enabled: !!user,
    staleTime: 5 * 60_000,
  })
  const list = user ? (q.data?.logos ?? []) : []
  const images = useQueries({
    queries: list.map((logo) => ({
      queryKey: ["qr-logo", logo.url],
      queryFn: () => toDataUri(logo.url),
      staleTime: Number.POSITIVE_INFINITY,
    })),
  })
  const logos: LoadedQrLogo[] = list.map((logo, i) => ({
    ...logo,
    src: images[i]?.data,
  }))
  const refresh = () => queryClient.invalidateQueries({ queryKey: KEY })
  const add = useMutation({
    mutationFn: async (file: File) =>
      addQrLogo(await readLogoFile(file), file.name.replace(/\.[^.]+$/, "")),
    onSuccess: refresh,
  })
  const remove = useMutation({ mutationFn: deleteQrLogo, onSuccess: refresh })
  return {
    signedIn: !!user,
    logos,
    add: add.mutateAsync,
    adding: add.isPending,
    remove: remove.mutateAsync,
  }
}

const LOGO_TYPES = ["image/png", "image/jpeg", "image/webp"]
const LOGO_MAX_BYTES = 512_000

/** A picked logo file as a data URI, checked against the server's limits. */
export function readLogoFile(file: File): Promise<string> {
  if (!LOGO_TYPES.includes(file.type))
    return Promise.reject(new Error("Use a png, jpeg or webp image"))
  if (file.size > LOGO_MAX_BYTES)
    return Promise.reject(new Error("The logo must be under 512 KB"))
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result))
    reader.onerror = () => reject(new Error("Couldn't read that file"))
    reader.readAsDataURL(file)
  })
}
