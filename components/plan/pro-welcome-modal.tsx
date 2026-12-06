"use client"

import * as React from "react"
import { useQuery } from "@tanstack/react-query"
import { Dialog as DialogPrimitive } from "radix-ui"
import {
  Activity,
  ArrowLeft,
  ArrowRight,
  ChartLine,
  Crown,
  Globe,
  Image as ImageIcon,
  QrCode,
  Route,
  X,
  type LucideIcon,
} from "lucide-react"
import { AnimatePresence, motion, useReducedMotion } from "motion/react"

import { listCustomDomains, type FeatureName } from "@/lib/api"
import { cn } from "@/lib/utils"
import { useEntitlements, useLimit } from "@/hooks/use-entitlements"
import { DitherSurface } from "@/components/plan/dither-surface"
import { ProWelcomeDomainStep } from "@/components/plan/pro-welcome-domain"
import { ProWelcomeReadyStep } from "@/components/plan/pro-welcome-ready"
import { Button } from "@/components/ui/button"

type SetupStep = {
  id: "domain" | "ready"
  label: string
  heading: string
  description: string
}

const SETUP_STEPS: readonly SetupStep[] = [
  {
    id: "domain",
    label: "Domain",
    heading: "Connect your custom domain",
    description:
      "Serve short links on a domain you own. Configure DNS now or finish anytime from Domains.",
  },
  {
    id: "ready",
    label: "Explore Pro",
    heading: "Everything in Pro is ready",
    description:
      "Jump straight into any unlocked tool below, or head to your dashboard.",
  },
]

type UnlockTile = {
  id: string
  icon: LucideIcon
  label: string
  features: readonly FeatureName[]
}

const EASE_OUT_EXPO = [0.16, 1, 0.3, 1] as const

const WELCOME_TITLE = "Welcome to spoo.me Pro"
const WELCOME_DESCRIPTION =
  "Your workspace is upgraded and every Pro tool is live. Connect your domain or jump straight into your new features."

export function ProWelcomeModal({
  open,
  onDismiss,
  onComplete,
  onLaunch,
  returnLabel = "Go to dashboard",
}: {
  open: boolean
  onDismiss: () => void
  onComplete: () => void
  onLaunch?: () => void
  returnLabel?: string
}) {
  // 0 = Welcome to Pro; 1..N = setup steps (domain, ready).
  const [stage, setStage] = React.useState(0)
  const [direction, setDirection] = React.useState(1)
  const [hasUnsavedDomain, setHasUnsavedDomain] = React.useState(false)
  const reducedMotion = useReducedMotion()

  const { entitlements } = useEntitlements()
  const domainLimit = useLimit("custom_domains_max")
  const domainMax = domainLimit.max > 0 ? domainLimit.max : 5
  const customDomainsHidden = entitlements?.features.custom_domains === "hidden"

  const setupSteps = React.useMemo(
    () =>
      customDomainsHidden
        ? SETUP_STEPS.filter((step) => step.id !== "domain")
        : SETUP_STEPS,
    [customDomainsHidden]
  )

  const unlocks = React.useMemo<readonly UnlockTile[]>(() => {
    const all: readonly UnlockTile[] = [
      {
        id: "domains",
        icon: Globe,
        label: domainLimit.unlimited
          ? "Unlimited custom domains"
          : `${domainMax} custom domains`,
        features: ["custom_domains"],
      },
      {
        id: "previews",
        icon: ImageIcon,
        label: "Custom social previews",
        features: ["custom_meta_tags"],
      },
      {
        id: "routing",
        icon: Route,
        label: "Geo, A/B & schedules",
        features: ["geo_targeting", "ab_variants", "link_scheduling"],
      },
      {
        id: "live",
        icon: Activity,
        label: "Live click stream",
        features: ["live_click_stream"],
      },
      {
        id: "analytics",
        icon: ChartLine,
        label: "2-year analytics",
        features: ["analytics_extra_views", "viral_full_tracking"],
      },
      {
        id: "qr",
        icon: QrCode,
        label: "Branded QR codes",
        features: ["qr_custom_logo"],
      },
    ]
    return all.filter((tile) =>
      tile.features.some((key) => entitlements?.features[key] !== "hidden")
    )
  }, [domainLimit.unlimited, domainMax, entitlements?.features])

  const domainsQuery = useQuery({
    queryKey: ["domains"],
    queryFn: listCustomDomains,
    enabled: open && !customDomainsHidden,
  })
  const items = domainsQuery.data?.items ?? []
  const hasVerifiedDomain = items.some((d) => d.status === "ACTIVE")

  React.useEffect(() => {
    if (open) {
      setStage(0)
      setDirection(1)
      setHasUnsavedDomain(false)
    }
  }, [open])

  function goTo(nextStage: number) {
    setDirection(nextStage >= stage ? 1 : -1)
    setStage(nextStage)
  }

  const isWelcome = stage === 0
  const setupIndex = stage - 1
  const currentSetup =
    setupIndex >= 0 && setupIndex < setupSteps.length
      ? setupSteps[setupIndex]
      : null
  const isLast = stage >= setupSteps.length
  const guardUnsavedDomain = currentSetup?.id === "domain" && hasUnsavedDomain

  const domainHeading = hasVerifiedDomain
    ? "Your custom domain is ready"
    : SETUP_STEPS[0].heading
  const domainDescription = hasVerifiedDomain
    ? domainLimit.unlimited
      ? "Your domain is connected for branded short links. You can add more domains anytime."
      : `Your domain is connected for branded short links. You can add up to ${domainMax} domains anytime.`
    : SETUP_STEPS[0].description

  const activeTitle = isWelcome
    ? WELCOME_TITLE
    : currentSetup?.id === "domain"
      ? domainHeading
      : (currentSetup?.heading ?? WELCOME_TITLE)
  const activeDescription = isWelcome
    ? WELCOME_DESCRIPTION
    : currentSetup?.id === "domain"
      ? domainDescription
      : (currentSetup?.description ?? WELCOME_DESCRIPTION)

  const progressDots = [0, ...setupSteps.map((_, index) => index + 1)]

  return (
    <DialogPrimitive.Root
      open={open}
      onOpenChange={(nextOpen) => {
        if (!nextOpen) onDismiss()
      }}
    >
      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay
          data-slot="dialog-overlay"
          className="data-open:fade-in-0 data-closed:fade-out-0 fixed inset-0 isolate z-50 bg-black/40 duration-200 data-closed:animate-out data-open:animate-in supports-backdrop-filter:backdrop-blur-xs dark:bg-black/65"
        />
        <DialogPrimitive.Content
          data-slot="dialog-content"
          onInteractOutside={(e) => {
            if (guardUnsavedDomain) e.preventDefault()
          }}
          onEscapeKeyDown={(e) => {
            if (guardUnsavedDomain) e.preventDefault()
          }}
          className="fixed top-1/2 left-1/2 z-50 flex max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] max-w-[520px] -translate-x-1/2 -translate-y-1/2 flex-col overflow-hidden rounded-2xl bg-card text-card-foreground shadow-[0_24px_72px_-16px_rgba(0,0,0,0.22)] outline-none ring-1 ring-foreground/10 dark:shadow-[0_32px_96px_-20px_rgba(0,0,0,0.85)]"
        >
          <DialogPrimitive.Title className="sr-only">
            {activeTitle}
          </DialogPrimitive.Title>
          <DialogPrimitive.Description className="sr-only">
            {activeDescription}
          </DialogPrimitive.Description>

          <motion.div
            initial={reducedMotion ? false : { opacity: 0, scale: 0.95, y: 12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            transition={{ duration: 0.3, ease: EASE_OUT_EXPO }}
            className="flex min-h-0 flex-1 flex-col"
          >
            <AnimatePresence mode="wait" initial={false} custom={direction}>
              {isWelcome ? (
                <motion.div
                  key="welcome"
                  initial={reducedMotion ? false : { opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={
                    reducedMotion
                      ? undefined
                      : { opacity: 0, x: -18, transition: { duration: 0.16 } }
                  }
                  className="relative flex min-h-0 flex-1 flex-col"
                >
                  {/* Top-right dismiss pinned over the stage */}
                  <button
                    type="button"
                    aria-label="Close"
                    onClick={onDismiss}
                    className="absolute top-3.5 right-3.5 z-20 flex size-8 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-muted/70 hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/50"
                  >
                    <X className="size-4" />
                  </button>

                  <div className="min-h-0 flex-1 overflow-y-auto">
                    {/* Theme-aware Bayer-dithered stage */}
                    <div className="relative h-48 shrink-0 overflow-hidden bg-card">
                      <DitherSurface variant="stage" />

                      {/* Centered themed spoo emblem with entrance pulse rings */}
                      <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
                        {!reducedMotion && (
                          <>
                            <motion.span
                              aria-hidden
                              initial={{ scale: 0.65, opacity: 0.65 }}
                              animate={{ scale: 2.25, opacity: 0 }}
                              transition={{
                                duration: 1.15,
                                ease: EASE_OUT_EXPO,
                                delay: 0.08,
                              }}
                              className="absolute size-20 rounded-full border border-brand/55"
                            />
                            <motion.span
                              aria-hidden
                              initial={{ scale: 0.72, opacity: 0.4 }}
                              animate={{ scale: 1.85, opacity: 0 }}
                              transition={{
                                duration: 1.05,
                                ease: EASE_OUT_EXPO,
                                delay: 0.24,
                              }}
                              className="absolute size-20 rounded-full border border-foreground/25"
                            />
                          </>
                        )}

                        <motion.div
                          initial={
                            reducedMotion
                              ? false
                              : { opacity: 0, scale: 0.8, y: 6 }
                          }
                          animate={{ opacity: 1, scale: 1, y: 0 }}
                          transition={{
                            type: "spring",
                            stiffness: 290,
                            damping: 22,
                            delay: 0.06,
                          }}
                          className="relative flex size-16 items-center justify-center rounded-2xl border border-border/80 bg-white shadow-[0_8px_32px_rgba(124,58,237,0.22),inset_0_1px_0_rgba(255,255,255,1)] dark:border-white/15 dark:bg-zinc-950/95 dark:shadow-[0_0_52px_rgba(139,92,246,0.45),inset_0_1px_0_rgba(255,255,255,0.18)]"
                        >
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img
                            src="/brand/logo-black.png"
                            alt="spoo.me"
                            width={34}
                            height={34}
                            className="block size-8.5 object-contain dark:hidden"
                          />
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img
                            src="/brand/logo-white.png"
                            alt="spoo.me"
                            width={34}
                            height={34}
                            className="hidden size-8.5 object-contain dark:block"
                          />
                        </motion.div>
                      </div>
                    </div>

                    {/* Staggered welcome copy & unlocked features with real icons */}
                    <div className="px-6 pt-1 pb-5 text-center sm:px-7">
                      <motion.div
                        initial={reducedMotion ? false : { opacity: 0, y: 8 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{
                          duration: 0.32,
                          delay: 0.14,
                          ease: EASE_OUT_EXPO,
                        }}
                        className="flex justify-center"
                      >
                        <span className="inline-flex items-center gap-1.5 rounded-full border border-brand/25 bg-brand/10 px-2.5 py-0.5 font-medium text-brand text-xs">
                          <Crown className="size-3" aria-hidden />
                          Pro unlocked
                        </span>
                      </motion.div>

                      <motion.div
                        initial={reducedMotion ? false : { opacity: 0, y: 8 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{
                          duration: 0.34,
                          delay: 0.22,
                          ease: EASE_OUT_EXPO,
                        }}
                      >
                        <h2 className="mt-3.5 text-balance font-medium text-2xl text-foreground leading-tight tracking-tight sm:text-[28px]">
                          {WELCOME_TITLE}
                        </h2>
                        <p className="mx-auto mt-2 max-w-sm text-muted-foreground text-sm leading-relaxed">
                          {WELCOME_DESCRIPTION}
                        </p>
                      </motion.div>

                      {unlocks.length > 0 && (
                        <div className="mt-6 grid grid-cols-2 gap-2 text-left">
                          {unlocks.map(({ id, icon: Icon, label }, idx) => (
                            <motion.div
                              key={id}
                              initial={
                                reducedMotion ? false : { opacity: 0, y: 6 }
                              }
                              animate={{ opacity: 1, y: 0 }}
                              transition={{
                                duration: 0.26,
                                delay: 0.28 + idx * 0.035,
                                ease: EASE_OUT_EXPO,
                              }}
                              className="flex items-center gap-2.5 rounded-xl border border-border/60 bg-muted/25 px-3 py-2.5 text-[13px] text-foreground"
                            >
                              <Icon
                                className="size-4 shrink-0 text-muted-foreground"
                                strokeWidth={1.75}
                                aria-hidden
                              />
                              <span className="truncate">{label}</span>
                            </motion.div>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Pinned welcome CTA footer */}
                  <motion.div
                    initial={reducedMotion ? false : { opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{
                      duration: 0.3,
                      delay: 0.5,
                      ease: EASE_OUT_EXPO,
                    }}
                    className="flex shrink-0 flex-col items-center gap-2 px-6 pt-1 pb-6 sm:px-7 sm:pb-7"
                  >
                    <Button
                      type="button"
                      onClick={() => goTo(1)}
                      className="w-full"
                    >
                      Get started
                      <ArrowRight data-icon="inline-end" />
                    </Button>
                    <button
                      type="button"
                      onClick={onDismiss}
                      className="py-1 text-[13px] text-muted-foreground transition-colors hover:text-foreground focus-visible:text-foreground focus-visible:outline-none"
                    >
                      {returnLabel}
                    </button>
                  </motion.div>
                </motion.div>
              ) : (
                <motion.div
                  key="setup-shell"
                  initial={reducedMotion ? false : { opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={reducedMotion ? undefined : { opacity: 0 }}
                  className="flex min-h-0 flex-1 flex-col"
                >
                  {/* Clean theme-matched compact dither header */}
                  <div className="relative h-14 shrink-0 overflow-hidden border-border/60 border-b bg-muted/25">
                    <DitherSurface
                      variant="band"
                      phaseOffset={setupIndex * 1.15}
                    />
                    <div className="relative z-10 flex h-full items-center justify-end px-4">
                      <button
                        type="button"
                        aria-label="Close"
                        onClick={onDismiss}
                        className="flex size-8 shrink-0 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-card/70 hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/50"
                      >
                        <X className="size-4" />
                      </button>
                    </div>
                  </div>

                  {/* Step content */}
                  <div className="min-h-0 flex-1 overflow-y-auto p-6">
                    <AnimatePresence
                      mode="wait"
                      initial={false}
                      custom={direction}
                    >
                      {currentSetup && (
                        <motion.div
                          key={currentSetup.id}
                          custom={direction}
                          initial={
                            reducedMotion
                              ? false
                              : { opacity: 0, x: direction * 16 }
                          }
                          animate={{ opacity: 1, x: 0 }}
                          exit={
                            reducedMotion
                              ? undefined
                              : { opacity: 0, x: direction * -12 }
                          }
                          transition={{
                            duration: 0.18,
                            ease: EASE_OUT_EXPO,
                          }}
                          className="space-y-5"
                        >
                          <div>
                            <h2 className="font-medium text-foreground text-xl tracking-tight">
                              {currentSetup.id === "domain"
                                ? domainHeading
                                : currentSetup.heading}
                            </h2>
                            <p className="mt-1 text-[13px] text-muted-foreground leading-relaxed">
                              {currentSetup.id === "domain"
                                ? domainDescription
                                : currentSetup.description}
                            </p>
                          </div>

                          {currentSetup.id === "domain" && (
                            <ProWelcomeDomainStep
                              onDirtyChange={setHasUnsavedDomain}
                            />
                          )}
                          {currentSetup.id === "ready" && (
                            <ProWelcomeReadyStep
                              onLaunch={onLaunch ?? onComplete}
                              hasVerifiedDomain={hasVerifiedDomain}
                            />
                          )}
                        </motion.div>
                      )}
                    </AnimatePresence>
                  </div>

                  {/* Single-track footer: Back, quiet progress dots, primary action */}
                  <div className="flex shrink-0 items-center justify-between gap-3 border-border/60 border-t bg-muted/20 px-6 py-3.5">
                    <Button
                      type="button"
                      variant="ghost"
                      onClick={() => goTo(stage - 1)}
                    >
                      <ArrowLeft data-icon="inline-start" />
                      Back
                    </Button>

                    <div aria-hidden className="flex items-center gap-1.5">
                      {progressDots.map((dot) => (
                        <span
                          key={dot}
                          className={cn(
                            "h-1.5 rounded-full transition-all duration-200",
                            dot === stage
                              ? "w-4 bg-foreground"
                              : "w-1.5 bg-border"
                          )}
                        />
                      ))}
                    </div>

                    {isLast ? (
                      <Button type="button" onClick={onComplete}>
                        {returnLabel}
                        <ArrowRight data-icon="inline-end" />
                      </Button>
                    ) : (
                      <Button type="button" onClick={() => goTo(stage + 1)}>
                        Continue
                        <ArrowRight data-icon="inline-end" />
                      </Button>
                    )}
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </motion.div>
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  )
}
