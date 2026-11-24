import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = {
  title: "Terms of Service — blaqbrd",
  description: "Terms of Service for blaqbrd AI Math Blackboard.",
};

export default function TermsPage() {
  return (
    <main className="min-h-screen bg-black px-6 py-14 text-zinc-300">
      <div className="mx-auto max-w-2xl">
        <div className="flex items-center justify-between">
          <Link
            href="/"
            className="inline-flex items-center gap-2 font-excalifont text-xl tracking-wider text-white transition hover:opacity-80"
          >
            <span>←</span>
            <span>BLAQBRD</span>
          </Link>
          <Link
            href="/privacy"
            className="text-xs text-zinc-500 transition hover:text-white"
          >
            Privacy Policy
          </Link>
        </div>

        <h1 className="mt-10 font-excalifont text-4xl text-white">
          Terms of Service
        </h1>
        <p className="mt-2 font-mono text-xs text-zinc-500">
          Last updated: November 2026
        </p>

        <div className="mt-8 space-y-6 text-sm leading-relaxed text-zinc-300">
          <section className="space-y-2">
            <h2 className="font-excalifont text-xl text-white">
              1. Eligibility (18+ Only)
            </h2>
            <p>
              You must be at least 18 years old to create an account, subscribe
              to paid plans, or use blaqbrd. By creating an account, you confirm
              that you meet this age requirement.
            </p>
          </section>

          <section className="space-y-2">
            <h2 className="font-excalifont text-xl text-white">
              2. AI Tutoring Disclaimer
            </h2>
            <p>
              blaqbrd provides AI-powered voice and visual math tutoring for
              educational study and practice. While we verify solutions before
              presenting them, AI systems can make mistakes. Always double-check
              critical academic, exam, or professional calculations.
            </p>
          </section>

          <section className="space-y-2">
            <h2 className="font-excalifont text-xl text-white">
              3. Plans, Quotas & Billing
            </h2>
            <p>
              Guest visitors receive limited daily trial sessions. Registered
              Free accounts include 15 live AI tutor minutes per month. Paid Pro
              subscriptions ($19/month) include 200 live AI tutor minutes per
              month, resetting monthly.
            </p>
            <p>
              All paid subscriptions are processed by{" "}
              <span className="text-white">Polar</span> acting as our Merchant
              of Record. Subscriptions renew automatically unless canceled
              before the next billing date. You can cancel at any time, and your
              Pro quota remains active through the end of the current billing
              period.
            </p>
          </section>

          <section className="space-y-2">
            <h2 className="font-excalifont text-xl text-white">
              4. Shared Lessons & Acceptable Use
            </h2>
            <p>
              When you choose to share a saved lesson via a public link
              (<code className="text-zinc-200">/lesson/[slug]</code>), anyone
              with that link can view the chalk replay and listen to the
              recorded AI voice explanation. Do not upload unlawful content,
              attempt to bypass usage quotas or rate limits, or scrape or abuse
              the API.
            </p>
          </section>

          <section className="space-y-2">
            <h2 className="font-excalifont text-xl text-white">
              5. Contact
            </h2>
            <p>
              Questions about these terms or billing? Reach us at{" "}
              <a
                href="mailto:calebakomaye@outlook.com"
                className="text-white underline underline-offset-4 hover:text-zinc-300"
              >
                calebakomaye@outlook.com
              </a>
              .
            </p>
          </section>
        </div>
      </div>
    </main>
  );
}
