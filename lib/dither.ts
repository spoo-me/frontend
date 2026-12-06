/**
 * Bayer 4x4 ordered dithering primitives for procedural obsidian stage and
 * header surfaces. Produces deterministic pixel thresholds and continuous
 * light fields ready for crisp quantized pixel rendering.
 */
export const BAYER_4X4: readonly (readonly number[])[] = [
  [0, 8, 2, 10],
  [12, 4, 14, 6],
  [3, 11, 1, 9],
  [15, 7, 13, 5],
]

/** Normalized Bayer 4x4 threshold in (0, 1) for integer pixel coordinates. */
export function bayerThreshold(x: number, y: number): number {
  const row = BAYER_4X4[((y % 4) + 4) % 4]
  const value = row[((x % 4) + 4) % 4]
  return (value + 0.5) / 16
}

export type FieldSample = {
  /** Base monochrome stipple intensity in [0, 1]. */
  intensity: number
  /** Narrow crest intensity in [0, 1] for violet signal pixels. */
  ridge: number
}

export type AuroraStageSample = {
  /** Subtle ambient grain / mist in [0, 1]. */
  ambient: number
  /** Primary Aurora Violet field intensity in [0, 1]. */
  violet: number
  /** Crisp luminous lavender-white crest & entrance pulse in [0, 1]. */
  highlight: number
}

function clamp01(value: number): number {
  return Math.min(1, Math.max(0, value))
}

/**
 * Evaluates a calm horizontal topographic light-field at normalized
 * coordinates nx, ny in [0, 1]. Used for compact header bands.
 */
export function sampleTopographicField(
  nx: number,
  ny: number,
  time: number,
  phaseOffset = 0
): FieldSample {
  const phase = time + phaseOffset

  const waveA = Math.sin(nx * Math.PI * 2.2 + phase * 0.7) * 0.16
  const waveB = Math.cos(nx * Math.PI * 4.4 - phase * 0.45 + ny * 1.6) * 0.07
  const crestY = 0.54 + waveA + waveB

  const dist = Math.abs(ny - crestY)
  const horizon = Math.exp(-(dist * dist) / 0.075)

  const contourWave =
    0.5 + 0.5 * Math.sin((ny - crestY) * Math.PI * 10 + nx * 1.8 - phase * 0.3)
  const contour = contourWave * Math.exp(-(dist * dist) / 0.24)

  const horizontalMask = Math.sin(clamp01(nx) * Math.PI)
  const edgeFade = 0.42 + 0.58 * Math.pow(horizontalMask, 0.45)

  const intensity = clamp01((0.14 + horizon * 0.52 + contour * 0.22) * edgeFade)

  const crestFocus = Math.exp(-Math.pow((nx - 0.62) / 0.46, 2))
  const ridge = clamp01(
    Math.exp(-(dist * dist) / 0.018) * (0.45 + 0.55 * crestFocus) * edgeFade
  )

  return { intensity, ridge }
}

/**
 * Evaluates a dramatic obsidian spotlight & Aurora Violet stage at normalized
 * coordinates nx, ny in [0, 1]. `pulse` in [0, 1] drives an outward entrance
 * shockwave from the center emblem over the opening second (1 = settled).
 */
export function sampleAuroraStage(
  nx: number,
  ny: number,
  time: number,
  pulse = 1
): AuroraStageSample {
  const dx = (nx - 0.5) * 1.45
  const dy = (ny - 0.48) * 1.05
  const r = Math.hypot(dx, dy)
  const angle = Math.atan2(dy, dx)

  // Bottom vignette so the stage melts seamlessly into the modal card surface.
  const bottomFade =
    ny < 0.68 ? 1 : ny >= 1 ? 0 : clamp01(1 - (ny - 0.68) / 0.32)
  const sideFade = 0.35 + 0.65 * Math.sin(clamp01(nx) * Math.PI)
  const mask = bottomFade * sideFade

  // Volumetric radial core behind the centered emblem.
  const core = Math.exp(-(r * r) / 0.16)
  const halo = Math.exp(-(r * r) / 0.42)

  // Subtle architectural light rays fanning from the emblem.
  const rays =
    0.5 + 0.5 * Math.cos(angle * 6 + time * 0.35 + Math.sin(r * 5 - time * 0.5))
  const rayField = rays * halo * 0.42

  // Twin sweeping aurora ribbons arcing across the upper horizon.
  const ribbonY =
    0.42 +
    Math.sin(nx * Math.PI * 2.1 + time * 0.55) * 0.12 +
    Math.cos(nx * Math.PI * 3.8 - time * 0.35) * 0.05
  const ribbonDist = Math.abs(ny - ribbonY)
  const ribbon = Math.exp(-(ribbonDist * ribbonDist) / 0.045)

  // Entrance shockwave ring expanding outward from center (pulse 0 -> 1).
  const p = clamp01(pulse)
  const waveRadius = p * 1.15
  const waveDist = Math.abs(r - waveRadius)
  const waveFade = Math.sin(p * Math.PI)
  const shockwave =
    p < 0.995 ? Math.exp(-(waveDist * waveDist) / 0.008) * waveFade * 1.15 : 0

  const ambient = clamp01((0.12 + halo * 0.45 + ribbon * 0.32) * mask)
  const violet = clamp01(
    (core * 0.85 + ribbon * 0.58 + rayField + shockwave * 0.7) * mask
  )
  const highlight = clamp01(
    (Math.exp(-(r * r) / 0.045) * 0.72 +
      Math.exp(-(ribbonDist * ribbonDist) / 0.008) * core * 0.55 +
      shockwave * 0.95) *
      mask
  )

  return { ambient, violet, highlight }
}
