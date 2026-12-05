"use client"

import * as React from "react"
import { AnimatePresence, motion } from "motion/react"
import {
  CalendarClock,
  Fingerprint,
  Gauge,
  Globe,
  History,
  Image,
  KeyRound,
  Layers,
  Link2,
  LockKeyhole,
  MapPin,
  MessagesSquare,
  QrCode,
  ScrollText,
  ShieldCheck,
  Split,
  Target,
  Undo2,
  Users,
  Webhook,
  type LucideIcon,
} from "lucide-react"

import type { Cadence, PlansResponse } from "@/lib/api"
import { formatLimit } from "@/lib/entitlements/copy"
import { foundingIsOpen } from "@/lib/plan-table"
import { cn } from "@/lib/utils"

/**
 * The plan tier pieces shared by /pricing and /upgrade: cadence toggle,
 * price, Pro's note line and the per-plan feature lists. Every number comes
 * from GET /api/v1/plans.
 */
export type FeatureLine = { icon: LucideIcon; text: React.ReactNode }
type Plan = PlansResponse["plans"][number]

const plural = (n: number, one: string, many: string) =>
  `${n.toLocaleString("en")} ${n === 1 ? one : many}`

/** A slot whose number is not in yet: same size, no text jump later. */
function Pending({ width }: { width: string }) {
  return (
    <span
      className={cn(
        "inline-block h-3.5 animate-pulse rounded bg-primary/10",
        width
      )}
    />
  )
}

function limitLine(
  plan: Plan | undefined,
  key: keyof Plan["limits"],
  phrase: (n: number) => string
): React.ReactNode {
  const n = plan?.limits[key]
  if (n === undefined) return <Pending width="w-32" />
  return n === -1 ? "Unlimited" : phrase(n)
}

export const BUSINESS_FEATURES: FeatureLine[] = [
  { icon: Users, text: "Team seats" },
  { icon: Target, text: "Conversion tracking" },
  { icon: Fingerprint, text: "SAML SSO" },
  { icon: ScrollText, text: "Audit logs" },
  { icon: ShieldCheck, text: "Uptime SLA" },
  { icon: MessagesSquare, text: "Dedicated Slack support" },
]

export function planFeatures(plans: PlansResponse | undefined): {
  free: FeatureLine[]
  pro: FeatureLine[]
} {
  const free = plans?.plans.find((p) => p.name === "free")
  const pro = plans?.plans.find((p) => p.name === "pro")
  const analytics = (plan: Plan | undefined) =>
    limitLine(
      plan,
      "analytics_window_days",
      (n) => `${formatLimit("analytics_window_days", n)} of analytics`
    )
  const bulk = (plan: Plan | undefined) =>
    limitLine(
      plan,
      "bulk_batch_max",
      (n) => `Bulk actions, ${n.toLocaleString("en")} at a time`
    )
  const endpoints = (plan: Plan | undefined) =>
    limitLine(plan, "webhook_endpoints_max", (n) =>
      plural(n, "webhook endpoint", "webhook endpoints")
    )
  return {
    free: [
      { icon: Link2, text: "Unlimited links and clicks" },
      { icon: History, text: analytics(free) },
      { icon: LockKeyhole, text: "Password, expiry and click limits" },
      { icon: QrCode, text: "QR codes" },
      { icon: Layers, text: bulk(free) },
      {
        icon: KeyRound,
        text: limitLine(
          free,
          "api_keys_max",
          (n) => `API and SDKs, ${plural(n, "key", "keys")}`
        ),
      },
      { icon: Webhook, text: endpoints(free) },
    ],
    pro: [
      {
        icon: Globe,
        text: limitLine(pro, "custom_domains_max", (n) =>
          plural(n, "custom domain", "custom domains")
        ),
      },
      { icon: Image, text: "Custom social preview cards" },
      { icon: QrCode, text: "Branded QR codes" },
      { icon: MapPin, text: "Geo targeting" },
      { icon: Split, text: "A/B split testing" },
      { icon: CalendarClock, text: "Link scheduling" },
      { icon: Undo2, text: "Expired-link fallback" },
      { icon: History, text: analytics(pro) },
      { icon: Layers, text: bulk(pro) },
      {
        icon: Gauge,
        text: limitLine(
          pro,
          "api_rate_multiplier",
          (n) => `${formatLimit("api_rate_multiplier", n)} API rate limit`
        ),
      },
      { icon: Webhook, text: endpoints(pro) },
    ],
  }
}

/** Pro's amount, struck list price and note line for one cadence. */
export function proPricing(
  plans: PlansResponse | undefined,
  cadence: Cadence,
  now: number = Date.now()
): { amount: number | undefined; struck: number | undefined; note: string } {
  const list = plans?.prices[cadence]
  const founding = plans?.founding ?? null
  if (foundingIsOpen(founding, now))
    return {
      amount: founding[cadence].amount,
      struck: list?.amount,
      note: `founding price, first ${founding.seats_total}`,
    }
  return {
    amount: list?.amount,
    struck: undefined,
    note: !plans
      ? ""
      : cadence === "monthly"
        ? "cancel anytime"
        : "paid once, never renews",
  }
}

/** Reactive wrapper over proPricing that flips when the founding window ends. */
export function useProPricing(
  plans: PlansResponse | undefined,
  cadence: Cadence
) {
  const [now, setNow] = React.useState(() => Date.now())
  const endsAt = plans?.founding?.until ?? null
  React.useEffect(() => {
    if (!endsAt) return
    const ms = Date.parse(endsAt) - Date.now()
    if (!Number.isFinite(ms) || ms <= 0) {
      setNow(Date.now())
      return
    }
    const id = window.setTimeout(
      () => setNow(Date.now()),
      Math.min(ms + 50, 2_147_483_647)
    )
    return () => window.clearTimeout(id)
  }, [endsAt])
  return proPricing(plans, cadence, now)
}

/** Mono caps pill in the brand tint; padding offsets the trailing tracking. */
export function BrandPill({ children }: { children: React.ReactNode }) {
  return (
    <span className="inline-flex h-5 items-center rounded-full bg-brand/10 pt-px pr-[calc(0.5rem-0.05em)] pl-2 font-medium font-mono text-[10px] text-brand uppercase leading-none tracking-wider">
      {children}
    </span>
  )
}

const CADENCES = [
  { value: "monthly", label: "Monthly" },
  { value: "year", label: "Yearly" },
] as const satisfies readonly { value: Cadence; label: string }[]

export function CadenceToggle({
  value,
  onChange,
  saving,
}: {
  value: Cadence
  onChange: (c: Cadence) => void
  saving: number | null
}) {
  const thumbId = React.useId()
  return (
    <div
      role="radiogroup"
      aria-label="Billing cadence"
      className="inline-flex items-center rounded-full border border-border/60 bg-muted/30 p-1"
    >
      {CADENCES.map((c) => (
        <button
          key={c.value}
          type="button"
          role="radio"
          aria-checked={value === c.value}
          onClick={() => onChange(c.value)}
          className={cn(
            "relative rounded-full px-4 py-1.5 font-medium text-sm transition-colors",
            value === c.value
              ? "text-foreground"
              : "text-muted-foreground hover:text-foreground"
          )}
        >
          {value === c.value && (
            <motion.span
              layoutId={thumbId}
              transition={{ type: "spring", stiffness: 500, damping: 35 }}
              className="absolute inset-0 rounded-full border border-border/60 bg-background shadow-soft dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.05)]"
            />
          )}
          <span className="relative z-10 flex items-center gap-2">
            {c.label}
            {c.value === "year" && saving !== null && (
              <span className="rounded-full bg-blue-500/10 px-2 py-0.5 font-medium text-blue-700 text-xs dark:bg-blue-400/15 dark:text-blue-300">
                Save {saving}%
              </span>
            )}
          </span>
        </button>
      ))}
    </div>
  )
}

/** Display price with the digit roll; dir picks which way the digits move. Sized by the nearest @container. */
export function PlanPrice({
  amount,
  struck,
  note,
  dir,
}: {
  amount: number | undefined
  struck?: number
  note: string
  dir: number
}) {
  return (
    <div className="flex h-10 items-baseline gap-1.5">
      {struck !== undefined && (
        <span className="@min-[13rem]:inline hidden text-lg text-muted-foreground tabular-nums line-through">
          US${struck}
        </span>
      )}
      <span className="flex items-baseline font-medium @min-[15rem]:text-4xl text-3xl text-foreground tabular-nums tracking-tight">
        US$
        <span className="inline-block overflow-hidden">
          {amount === undefined ? (
            <Pending width="w-10" />
          ) : (
            <AnimatePresence mode="popLayout" initial={false} custom={dir}>
              <motion.span
                key={amount}
                custom={dir}
                variants={{
                  enter: (d: number) => ({
                    y: d * 28,
                    opacity: 0,
                    filter: "blur(3px)",
                  }),
                  center: { y: 0, opacity: 1, filter: "blur(0px)" },
                  exit: (d: number) => ({
                    y: d * -28,
                    opacity: 0,
                    filter: "blur(3px)",
                  }),
                }}
                initial="enter"
                animate="center"
                exit="exit"
                transition={{ type: "spring", stiffness: 420, damping: 34 }}
                className="inline-block"
              >
                {amount}
              </motion.span>
            </AnimatePresence>
          )}
        </span>
      </span>
      <span className="@min-[15rem]:text-lg text-base text-muted-foreground">
        {note}
      </span>
    </div>
  )
}

/** The "Coming soon" placeholder that stands where Business's price will go. */
export function SoonPrice() {
  return (
    <div className="flex h-10 items-baseline">
      <span className="whitespace-nowrap font-medium @min-[15rem]:text-4xl text-3xl text-muted-foreground/50 tracking-tight">
        Coming soon
      </span>
    </div>
  )
}

export function FeatureList({
  leadIn,
  features,
}: {
  leadIn: string
  features: FeatureLine[]
}) {
  return (
    <>
      <p className="mt-6 font-medium text-foreground/80 text-sm">{leadIn}</p>
      <ul className="mt-3 space-y-2">
        {features.map(({ icon: Icon, text }, i) => (
          <li
            key={typeof text === "string" ? text : i}
            className="flex items-start gap-2.5 text-[15px] text-muted-foreground leading-6"
          >
            <Icon
              className="mt-1 size-4 shrink-0 text-muted-foreground"
              strokeWidth={1.5}
            />
            {text}
          </li>
        ))}
      </ul>
    </>
  )
}
