import type { ClickRow } from "@/lib/api"

type Seed = Omit<
  ClickRow,
  | "click_id"
  | "clicked_at"
  | "url_id"
  | "variant_index"
  | "redirect_ms"
  | "destination"
>

const SEEDS: Seed[] = [
  {
    short_code: "launch",
    domain: null,
    country: "US",
    city: "San Francisco",
    browser: "Chrome",
    os: "Mac OS X",
    device: "desktop",
    referrer: "news.ycombinator.com",
    bot_name: null,
    utm_source: "hn",
    utm_medium: null,
    utm_campaign: "launch",
  },
  {
    short_code: "spring",
    domain: null,
    country: "IN",
    city: "Bengaluru",
    browser: "Chrome",
    os: "Android",
    device: "mobile",
    referrer: "x.com",
    bot_name: null,
    utm_source: "x",
    utm_medium: "social",
    utm_campaign: "spring",
  },
  {
    short_code: "docs",
    domain: null,
    country: "DE",
    city: "Berlin",
    browser: "Firefox",
    os: "Linux",
    device: "desktop",
    referrer: "github.com",
    bot_name: null,
    utm_source: null,
    utm_medium: null,
    utm_campaign: null,
  },
  {
    short_code: "launch",
    domain: null,
    country: "GB",
    city: "London",
    browser: "Safari",
    os: "iOS",
    device: "mobile",
    referrer: null,
    bot_name: null,
    utm_source: "newsletter",
    utm_medium: "email",
    utm_campaign: "launch",
  },
  {
    short_code: "spring",
    domain: null,
    country: "BR",
    city: "São Paulo",
    browser: "Chrome",
    os: "Windows",
    device: "desktop",
    referrer: "google.com",
    bot_name: null,
    utm_source: null,
    utm_medium: null,
    utm_campaign: null,
  },
  {
    short_code: "launch",
    domain: null,
    country: "US",
    city: "Mountain View",
    browser: "Other",
    os: "Other",
    device: "unknown",
    referrer: null,
    bot_name: "Slackbot",
    utm_source: null,
    utm_medium: null,
    utm_campaign: null,
  },
  {
    short_code: "pricing",
    domain: null,
    country: "JP",
    city: "Tokyo",
    browser: "Safari",
    os: "Mac OS X",
    device: "desktop",
    referrer: "reddit.com",
    bot_name: null,
    utm_source: "reddit",
    utm_medium: null,
    utm_campaign: null,
  },
  {
    short_code: "docs",
    domain: null,
    country: "CA",
    city: "Toronto",
    browser: "Edge",
    os: "Windows",
    device: "desktop",
    referrer: "linkedin.com",
    bot_name: null,
    utm_source: "linkedin",
    utm_medium: "social",
    utm_campaign: "spring",
  },
]

const DESTINATIONS: Record<string, string> = {
  launch: "https://acme.dev/blog/launch-week",
  spring: "https://shop.acme.dev/collections/spring",
  docs: "https://docs.acme.dev/getting-started",
  pricing: "https://acme.dev/pricing",
}

/** Sample row n, timed `secondsAgo` before now. Ids are stable per n so rows key cleanly. */
export function sampleClick(n: number, secondsAgo: number): ClickRow {
  const seed = SEEDS[n % SEEDS.length]
  return {
    ...seed,
    click_id: `sample-${n}`,
    url_id: `sample-${seed.short_code}`,
    clicked_at: new Date(Date.now() - secondsAgo * 1_000).toISOString(),
    variant_index: null,
    redirect_ms: 4 + ((n * 7) % 23),
    destination: DESTINATIONS[seed.short_code] ?? null,
  }
}
