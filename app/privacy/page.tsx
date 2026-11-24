import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = {
  title: "Privacy Policy — blaqbrd",
  description: "Privacy Policy for blaqbrd AI Math Blackboard.",
};

export default function PrivacyPage() {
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
            href="/terms"
            className="text-xs text-zinc-500 transition hover:text-white"
          >
            Terms of Service
          </Link>
        </div>

        <h1 className="mt-10 font-excalifont text-4xl text-white">
          Privacy Policy
        </h1>
        <p className="mt-2 font-mono text-xs text-zinc-500">
          Last updated: November 2026
        </p>

        <div className="mt-8 space-y-6 text-sm leading-relaxed text-zinc-300">
          <section className="space-y-2">
            <h2 className="font-excalifont text-xl text-white">
              1. Information We Collect
            </h2>
            <ul className="list-disc space-y-1.5 pl-5">
              <li>
                <span className="text-white">Account data:</span> Your email
                address and authentication identifier when you sign in with
                email/password or Google OAuth.
              </li>
              <li>
                <span className="text-white">Study content:</span> Math prompts,
                uploaded worksheet PDFs/images, saved blackboard lessons, and
                recorded AI voice replays you choose to save or share.
              </li>
              <li>
                <span className="text-white">Usage & abuse protection:</span>{" "}
                Monthly live tutoring duration for plan quotas, and a one-way
                SHA-256 hashed IP address for unauthenticated guest rate
                limiting (raw IP addresses are never stored).
              </li>
            </ul>
          </section>

          <section className="space-y-2">
            <h2 className="font-excalifont text-xl text-white">
              2. How We Process Your Data
            </h2>
            <p>
              We rely on trusted infrastructure providers strictly to run blaqbrd:
            </p>
            <ul className="list-disc space-y-1.5 pl-5">
              <li>
                <span className="text-white">Google Gemini API:</span> Processes
                live voice audio, math prompts, and homework/board snapshots to
                generate tutoring responses.
              </li>
              <li>
                <span className="text-white">Supabase:</span> Stores user
                authentication, notebooks, saved lessons, and private audio
                replays protected by Row Level Security.
              </li>
              <li>
                <span className="text-white">Polar:</span> Handles payment
                processing, receipts, and subscription management as Merchant of
                Record. We never see or store your card details.
              </li>
              <li>
                <span className="text-white">Vercel:</span> Hosts the web
                application and serverless API routes.
              </li>
            </ul>
          </section>

          <section className="space-y-2">
            <h2 className="font-excalifont text-xl text-white">
              3. Shared Lessons
            </h2>
            <p>
              Saved lessons are private by default. Only lessons you explicitly
              share via the Share button become accessible at their unique{" "}
              <code className="text-zinc-200">/lesson/[slug]</code> link. Public
              replay pages never expose your email address or account ID.
            </p>
          </section>

          <section className="space-y-2">
            <h2 className="font-excalifont text-xl text-white">
              4. Deleting Your Data
            </h2>
            <p>
              You can delete individual saved lessons or notebooks directly in
              the app at any time. To request full account deletion, email{" "}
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
