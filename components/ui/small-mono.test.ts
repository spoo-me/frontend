import { readdirSync, readFileSync, statSync } from "node:fs"
import { join, relative } from "node:path"
import { describe, expect, it } from "vitest"

// Small mono is for data (ids, codes, keys, counts, timestamps) and caps
// labels. Sentences in 10-11px mono read cramped, so prose is 13px sans.
// Each file's count of small-mono classes may only go down; raising one is
// a deliberate edit here, for data, never for a sentence.
const SMALL_MONO =
  /font-mono[^"`]*text-\[1[01]px\]|text-\[1[01]px\][^"`]*font-mono/g

const ALLOWED: Record<string, number> = {
  "app/dashboard/apps/page.tsx": 4,
  "app/dashboard/developer/page.tsx": 2,
  "app/dashboard/domains/[id]/page.tsx": 4,
  "app/dashboard/error.tsx": 1,
  "app/dashboard/links/page.tsx": 1,
  "app/dashboard/settings/page.tsx": 2,
  "app/dashboard/webhooks/[id]/page.tsx": 7,
  "app/testimonials/[slug]/page.tsx": 4,
  "app/testimonials/page.tsx": 2,
  "components/dashboard/analytics/dimension-filter.tsx": 2,
  "components/dashboard/analytics/metric-control.tsx": 1,
  "components/dashboard/analytics/time-range-picker.tsx": 1,
  "components/dashboard/analytics/widget-shell.tsx": 1,
  "components/dashboard/analytics/widgets/donut-chart.tsx": 1,
  "components/dashboard/analytics/widgets/radial-chart.tsx": 1,
  "components/dashboard/analytics/widgets/treemap-chart.tsx": 1,
  "components/dashboard/command-menu.tsx": 1,
  "components/dashboard/kbd.tsx": 1,
  "components/dashboard/kpi.tsx": 1,
  "components/dashboard/links/link-feature-editors.tsx": 2,
  "components/dashboard/links/variant-breakdown.tsx": 1,
  "components/dashboard/overview/recent-links.tsx": 1,
  "components/dashboard/refresh-control.tsx": 1,
  "components/dashboard/segmented.tsx": 1,
  "components/dashboard/setup-checklist.tsx": 1,
  "components/dashboard/sidebar.tsx": 2,
  "components/dashboard/tags/tag-glyph.tsx": 2,
  "components/dashboard/tags/tag-picker.tsx": 4,
  "components/shared/qr-modal.tsx": 1,
  "components/dashboard/links/composer.tsx": 1,
  "components/dashboard/webhooks/endpoint-dialog.tsx": 1,
  "components/dashboard/webhooks/json-view.tsx": 1,
  "components/dashboard/webhooks/link-scope-picker.tsx": 1,
  "components/errors/bodies.tsx": 1,
  "components/errors/not-found-body.tsx": 1,
  "components/layout/header.tsx": 1,
  "components/magicui/globe.tsx": 1,
  "components/onboarding/steps/api-step.tsx": 1,
  "components/onboarding/steps/domain-step.tsx": 2,
  "components/plan/limited.tsx": 1,
  "components/plan/plan-row.tsx": 1,
  "components/plan/plan-tiers.tsx": 1,
  "components/preview/preview-view.tsx": 1,
  "components/report/report-form.tsx": 1,
  "components/sections/analytics-query-demo.tsx": 1,
  "components/sections/app-gallery.tsx": 1,
  "components/sections/deploy-diagram.tsx": 2,
  "components/sections/developer-client.tsx": 1,
  "components/sections/features.tsx": 3,
  "components/tools/domain-records.tsx": 2,
  "components/tools/hub-demos.tsx": 2,
  "components/tools/link-preview.tsx": 1,
  "components/tools/qr-code.tsx": 2,
  "components/tools/url-expander.tsx": 1,
  "components/ui/command.tsx": 1,
}

function walk(dir: string, out: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name)
    if (statSync(p).isDirectory()) walk(p, out)
    else if (p.endsWith(".tsx")) out.push(p)
  }
  return out
}

describe("small mono text", () => {
  it("never grows past the data uses already reviewed", () => {
    const violations: string[] = []
    for (const root of ["app", "components"]) {
      for (const file of walk(join(process.cwd(), root))) {
        const rel = relative(process.cwd(), file)
        const n = readFileSync(file, "utf8").match(SMALL_MONO)?.length ?? 0
        if (n > (ALLOWED[rel] ?? 0)) {
          violations.push(`${rel}: ${n} (allowed ${ALLOWED[rel] ?? 0})`)
        }
      }
    }
    expect(violations).toEqual([])
  })
})
