import { authedFetch, jsonInit, parse } from "./client"

/** A link's QR look on the wire. `logo: "custom"` names one of the
    account's uploads by `logo_url`. */
export type QrStyle = {
  dot_style: "square" | "rounded" | "extra-rounded"
  marker_border: "square" | "rounded-square" | "circle"
  marker_center: "square" | "circle"
  color: string
  logo: "spoo" | "none" | "custom"
  logo_url?: string | null
}

export type QrLogo = { id: string; url: string; name: string }

export function listQrLogos() {
  return authedFetch("/api/v1/me/qr-logos", { method: "GET" }).then((r) =>
    parse<{ logos: QrLogo[] }>(r)
  )
}

/** `image` is a data URI; the same image again returns the existing logo. */
export function addQrLogo(image: string, name: string) {
  return authedFetch(
    "/api/v1/me/qr-logos",
    jsonInit("POST", { image, name })
  ).then((r) => parse<QrLogo>(r))
}

export async function deleteQrLogo(id: string) {
  const res = await authedFetch(
    `/api/v1/me/qr-logos/${encodeURIComponent(id)}`,
    { method: "DELETE" }
  )
  if (!res.ok) await parse(res)
}
