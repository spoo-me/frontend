"use client"

import * as React from "react"
import { useTheme } from "next-themes"

import {
  bayerThreshold,
  sampleAuroraStage,
  sampleTopographicField,
} from "@/lib/dither"
import { cn } from "@/lib/utils"

const CELL_PX = 2
const FRAME_INTERVAL_MS = 45
const PULSE_DURATION_MS = 1250

type StagePalette = {
  ambient: readonly [number, number, number, number]
  violet: readonly [number, number, number, number]
  highlight: readonly [number, number, number, number]
}

type BandPalette = {
  ink: readonly [number, number, number, number]
  violet: readonly [number, number, number, number]
}

const DARK_STAGE: StagePalette = {
  ambient: [110, 92, 172, 74],
  violet: [139, 92, 246, 206],
  highlight: [237, 233, 254, 236],
}

const LIGHT_STAGE: StagePalette = {
  ambient: [148, 138, 178, 56],
  violet: [124, 58, 237, 138],
  highlight: [109, 40, 217, 198],
}

const DARK_BAND: BandPalette = {
  ink: [255, 255, 255, 36],
  violet: [156, 118, 255, 168],
}

const LIGHT_BAND: BandPalette = {
  ink: [24, 24, 27, 28],
  violet: [124, 58, 237, 116],
}

/**
 * Crisp Bayer 4x4 ordered-dither canvas adapted to both light and dark themes.
 * Always positioned as a background layer (`absolute inset-0`) so overlaid
 * header controls and close buttons never clip or shift.
 */
export function DitherSurface({
  variant = "band",
  className,
  phaseOffset = 0,
  intensityScale = 1,
}: {
  variant?: "stage" | "band"
  className?: string
  phaseOffset?: number
  intensityScale?: number
}) {
  const canvasRef = React.useRef<HTMLCanvasElement>(null)
  const timeRef = React.useRef(0)
  const mountedAtRef = React.useRef<number | null>(null)
  const { resolvedTheme } = useTheme()

  React.useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const ctx = canvas.getContext("2d")
    if (!ctx) return

    const isLight = resolvedTheme === "light"
    const stagePal = isLight ? LIGHT_STAGE : DARK_STAGE
    const bandPal = isLight ? LIGHT_BAND : DARK_BAND

    const motionQuery = window.matchMedia("(prefers-reduced-motion: reduce)")
    let reduced = motionQuery.matches
    let cols = 0
    let rows = 0
    let imageData: ImageData | null = null
    let rafId = 0
    let lastTick = 0
    if (mountedAtRef.current === null) {
      mountedAtRef.current = performance.now()
    }

    function currentPulse(now: number): number {
      if (reduced) return 1
      const start = mountedAtRef.current ?? now
      const elapsed = Math.min(
        1,
        Math.max(0, (now - start) / PULSE_DURATION_MS)
      )
      return 1 - Math.pow(1 - elapsed, 3)
    }

    function resize() {
      if (!canvas || !ctx) return
      const nextCols = Math.max(1, Math.floor(canvas.clientWidth / CELL_PX))
      const nextRows = Math.max(1, Math.floor(canvas.clientHeight / CELL_PX))
      if (nextCols === cols && nextRows === rows && imageData) return
      cols = nextCols
      rows = nextRows
      canvas.width = cols
      canvas.height = rows
      imageData = ctx.createImageData(cols, rows)
      draw(timeRef.current, currentPulse(performance.now()))
    }

    function draw(t: number, pulse: number) {
      if (!ctx || !imageData || cols === 0 || rows === 0) return
      const data = imageData.data
      const invX = cols > 1 ? 1 / (cols - 1) : 0
      const invY = rows > 1 ? 1 / (rows - 1) : 0

      let idx = 0
      if (variant === "stage") {
        const [ar, ag, ab, aa] = stagePal.ambient
        const [vr, vg, vb, va] = stagePal.violet
        const [hr, hg, hb, ha] = stagePal.highlight
        for (let y = 0; y < rows; y++) {
          const ny = y * invY
          for (let x = 0; x < cols; x++) {
            const threshold = bayerThreshold(x, y)
            const s = sampleAuroraStage(x * invX, ny, t, pulse)
            const hi = s.highlight * intensityScale
            const vi = s.violet * intensityScale
            const am = s.ambient * intensityScale

            if (hi > threshold * 0.96) {
              data[idx] = hr
              data[idx + 1] = hg
              data[idx + 2] = hb
              data[idx + 3] = ha
            } else if (vi > threshold * 0.9) {
              data[idx] = vr
              data[idx + 1] = vg
              data[idx + 2] = vb
              data[idx + 3] = va
            } else if (am > threshold) {
              data[idx] = ar
              data[idx + 1] = ag
              data[idx + 2] = ab
              data[idx + 3] = aa
            } else {
              data[idx] = 0
              data[idx + 1] = 0
              data[idx + 2] = 0
              data[idx + 3] = 0
            }
            idx += 4
          }
        }
      } else {
        const [ir, ig, ib, ia] = bandPal.ink
        const [vr, vg, vb, va] = bandPal.violet
        for (let y = 0; y < rows; y++) {
          const ny = y * invY
          for (let x = 0; x < cols; x++) {
            const threshold = bayerThreshold(x, y)
            const s = sampleTopographicField(x * invX, ny, t, phaseOffset)
            const ridge = s.ridge * intensityScale
            const base = s.intensity * intensityScale

            if (ridge > threshold * 0.85) {
              data[idx] = vr
              data[idx + 1] = vg
              data[idx + 2] = vb
              data[idx + 3] = va
            } else if (base > threshold) {
              data[idx] = ir
              data[idx + 1] = ig
              data[idx + 2] = ib
              data[idx + 3] = ia
            } else {
              data[idx] = 0
              data[idx + 1] = 0
              data[idx + 2] = 0
              data[idx + 3] = 0
            }
            idx += 4
          }
        }
      }

      ctx.putImageData(imageData, 0, 0)
    }

    function frame(now: number) {
      if (reduced) return
      rafId = window.requestAnimationFrame(frame)
      if (document.hidden) return
      if (now - lastTick < FRAME_INTERVAL_MS) return
      lastTick = now
      timeRef.current += 0.022
      draw(timeRef.current, currentPulse(now))
    }

    function onMotionChange(e: MediaQueryListEvent) {
      reduced = e.matches
      window.cancelAnimationFrame(rafId)
      if (reduced) {
        draw(0, 1)
      } else {
        lastTick = performance.now()
        rafId = window.requestAnimationFrame(frame)
      }
    }

    resize()
    const observer = new ResizeObserver(resize)
    observer.observe(canvas)
    motionQuery.addEventListener("change", onMotionChange)

    if (!reduced) {
      lastTick = performance.now()
      rafId = window.requestAnimationFrame(frame)
    }

    return () => {
      window.cancelAnimationFrame(rafId)
      observer.disconnect()
      motionQuery.removeEventListener("change", onMotionChange)
    }
  }, [resolvedTheme, variant, phaseOffset, intensityScale])

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className={cn(
        "pointer-events-none absolute inset-0 block size-full [image-rendering:pixelated]",
        className
      )}
    />
  )
}
