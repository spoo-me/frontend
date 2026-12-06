import { describe, expect, it } from "vitest"

import {
  BAYER_4X4,
  bayerThreshold,
  sampleAuroraStage,
  sampleTopographicField,
} from "./dither"

describe("dither primitives", () => {
  it("maps every 4x4 cell to a unique threshold in (0, 1)", () => {
    const seen = new Set<number>()
    for (let y = 0; y < 4; y++) {
      for (let x = 0; x < 4; x++) {
        const t = bayerThreshold(x, y)
        expect(t).toBeGreaterThan(0)
        expect(t).toBeLessThan(1)
        seen.add(t)
      }
    }
    expect(seen.size).toBe(BAYER_4X4.length * BAYER_4X4[0].length)
  })

  it("tiles seamlessly across coordinates including negative values", () => {
    expect(bayerThreshold(4, 4)).toBe(bayerThreshold(0, 0))
    expect(bayerThreshold(7, 9)).toBe(bayerThreshold(3, 1))
    expect(bayerThreshold(-1, -1)).toBe(bayerThreshold(3, 3))
  })

  it("keeps topographic field intensities bounded in [0, 1]", () => {
    for (let ny = 0; ny <= 1; ny += 0.25) {
      for (let nx = 0; nx <= 1; nx += 0.2) {
        const sample = sampleTopographicField(nx, ny, 1.25, 0.5)
        expect(sample.intensity).toBeGreaterThanOrEqual(0)
        expect(sample.intensity).toBeLessThanOrEqual(1)
        expect(sample.ridge).toBeGreaterThanOrEqual(0)
        expect(sample.ridge).toBeLessThanOrEqual(1)
      }
    }
  })

  it("keeps aurora stage intensities bounded and fades cleanly to bottom edge", () => {
    for (const pulse of [0, 0.35, 0.7, 1]) {
      for (let ny = 0; ny <= 1; ny += 0.25) {
        for (let nx = 0; nx <= 1; nx += 0.25) {
          const s = sampleAuroraStage(nx, ny, 0.8, pulse)
          expect(s.ambient).toBeGreaterThanOrEqual(0)
          expect(s.ambient).toBeLessThanOrEqual(1)
          expect(s.violet).toBeGreaterThanOrEqual(0)
          expect(s.violet).toBeLessThanOrEqual(1)
          expect(s.highlight).toBeGreaterThanOrEqual(0)
          expect(s.highlight).toBeLessThanOrEqual(1)
        }
      }
    }
    // Bottom edge fades cleanly into obsidian modal surface
    const bottom = sampleAuroraStage(0.5, 1, 0.5, 1)
    expect(bottom.ambient).toBe(0)
    expect(bottom.violet).toBe(0)
    expect(bottom.highlight).toBe(0)
  })
})
