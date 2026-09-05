import type { Metadata } from "next"
import Link from "next/link"
import { notFound } from "next/navigation"
import { ArrowUpRight } from "lucide-react"

import { Header } from "@/components/layout/header"
import { Footer } from "@/components/layout/footer"
import { PageFrame, Section } from "@/components/shared/section-shell"
import { SectionHeading } from "@/components/shared/section-heading"
import { type FaqItem, FaqJsonLd, FaqList } from "@/components/shared/faq"
import { BrandIcons } from "@/components/icons/brand-icons"
import { Button } from "@/components/ui/button"
import { PRICING_ENABLED } from "@/lib/flags"
import { siteConfig } from "@/lib/site-config"
import { PricingTable, PricingTiers } from "./pricing-client"

export const metadata: Metadata = {
  title: "Pricing",
  description:
    "Free for every link and every click. Pro for your domain, your preview card and your routing rules. Self-host for free with full parity.",
}

const FAQ: FaqItem[] = [
  {
    q: "Can I get a refund?",
    a: "Yes. Any payment, monthly or one year, can be refunded within 14 days. Write to support@spoo.me from the account's email address.",
  },
  {
    q: "What does the founding price mean?",
    a: "Pro is discounted for the first 100 accounts or until the date shown on the plan, whichever comes first. The price you join at stays yours for as long as you stay subscribed. If the subscription lapses, the regular price applies when you come back.",
  },
  {
    q: "Does the one year option renew?",
    a: "No. You pay once for twelve months. We email you before it ends and you decide whether to pay again. Nothing is charged on its own.",
  },
  {
    q: "What happens when Pro ends?",
    a: "Nothing is deleted. Your links keep redirecting and your clicks keep counting. Pro-only settings switch off until you renew, then switch back on as they were.",
  },
  {
    q: "Does self-hosting include the Pro features?",
    a: "Yes. The open source release is the same code that serves spoo.me, with every feature on this page and no plan to buy. Paid plans are for the hosted service.",
  },
  {
    q: "When does Business open?",
    a: "There is no date yet. Business adds team seats and conversion tracking on top of Pro. Join the waitlist and we email you the day it opens.",
  },
]

export default function PricingPage() {
  if (!PRICING_ENABLED) notFound()

  return (
    <>
      <Header />
      <main className="overflow-hidden pt-20">
        <PageFrame>
          <Section>
            <div className="px-5 pt-28 pb-20 sm:px-9">
              <SectionHeading
                level={1}
                title="Pricing"
                description="Free covers every link and every click. Pro adds the parts that carry your brand."
              />
              <div className="mt-12">
                <PricingTiers />
              </div>
              <p className="mt-14 text-center text-[13px] text-muted-foreground">
                14-day refund on every payment.
              </p>
            </div>
          </Section>

          <Section>
            <div className="px-5 py-24 sm:px-9">
              <SectionHeading title="Compare plans" />
              <div className="mt-14">
                <PricingTable />
              </div>
            </div>
          </Section>

          <Section>
            <div className="flex flex-col items-center px-5 py-24 sm:px-9">
              <SectionHeading
                title="Same core, your server."
                description="Every plan runs on the same open source code. Self-hosting is free, with full parity: every feature on this page, including the Pro ones, on your own domain and your own database. Paid plans are for the hosted service at spoo.me."
              />
              <Button asChild variant="outline" className="mt-8">
                <a
                  href={siteConfig.links.github}
                  target="_blank"
                  rel="noreferrer"
                >
                  <BrandIcons.github
                    className="size-4"
                    data-icon="inline-start"
                  />
                  Self-host from source
                  <ArrowUpRight className="size-3.5" data-icon="inline-end" />
                </a>
              </Button>
            </div>
          </Section>

          <Section>
            <div className="px-5 py-24 sm:px-9">
              <FaqJsonLd items={FAQ} />
              <SectionHeading
                title="Before you pay"
                description="The parts of billing worth knowing up front."
              />
              <div className="mx-auto mt-12 max-w-2xl">
                <FaqList items={FAQ} />
              </div>
              <p className="mt-10 text-center">
                <Link
                  href="/contact"
                  className="inline-flex items-center gap-1 text-[13px] text-muted-foreground transition-colors hover:text-foreground"
                >
                  Ask us anything else
                  <ArrowUpRight className="size-3.5" />
                </Link>
              </p>
            </div>
          </Section>
        </PageFrame>
      </main>
      <Footer />
    </>
  )
}
