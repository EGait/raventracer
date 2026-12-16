import type { Metadata } from "next";
import Link from "next/link";
import { pageMetadata } from "@/lib/seo";

export const metadata: Metadata = pageMetadata("/report", {
  title: "Personal scam report (coming soon)",
  description:
    "A written report on a drained wallet: where the funds went, linked wallets, known scam labels and who to report it to. Information only; we do not recover funds.",
});

/**
 * Preview of the paid personal report. Nothing here takes payment or collects data yet:
 * no wallet code, no form, no email. The pay flow will be added to this route when it's ready.
 */

const INCLUDED = [
  { title: "Where the funds went", body: "Every hop we can follow from your wallet, with amounts and dates, in plain English." },
  { title: "Linked wallets", body: "Other wallets the scammer used to move or split the money, and how they connect." },
  { title: "Known scam labels", body: "Which addresses are already flagged as drainers, mixers or scam wallets, and where that label comes from." },
  { title: "What to do next", body: "Which exchange received the funds and how to report it to them, plus how to file a police or IC3 report." },
];

const STEPS = [
  { title: "Pay in USDC on Solana", body: "Connect your wallet and approve one transfer, or scan a Solana Pay QR code on your phone. The only thing you ever sign is the payment." },
  { title: "Tell us what happened", body: "The wallet address(es), any transaction signatures you have, a short description, and an email for delivery." },
  { title: "Get your written report", body: "We run the trace, check the results by hand and send you the report." },
];

function ComingSoon() {
  return (
    <span className="rounded-full border border-accent/40 bg-accent/10 px-3 py-1 text-xs font-semibold uppercase tracking-widest text-accent">
      Coming soon
    </span>
  );
}

export default function Report() {
  return (
    <div className="mx-auto max-w-3xl px-4 py-16 sm:py-20">
      <div className="flex flex-wrap items-center gap-3">
        <p className="text-sm font-medium uppercase tracking-widest text-accent">Personal report</p>
        <ComingSoon />
      </div>
      <h1 className="mt-3 text-4xl font-bold tracking-tight sm:text-5xl">A written report on your stolen funds.</h1>
      <p className="mt-4 text-lg text-muted">
        The <Link href="/?tab=trace" className="text-foreground underline hover:text-accent">free trace</Link> stays
        free. The personal report goes deeper: we look into your case and write it up so you can hand it to an
        exchange or the police.
      </p>

      <div className="mt-8 rounded-xl border border-warn/40 bg-warn/10 p-5">
        <p className="font-semibold">Information only. We do not recover funds.</p>
        <p className="mt-1 text-sm text-muted">
          The report tells you where your money went and who to contact. It can&apos;t get your money back, and anyone
          who promises they can, for a fee, is almost always running a second scam.
        </p>
      </div>

      <section className="mt-12">
        <h2 className="text-2xl font-bold tracking-tight">What&apos;s in the report</h2>
        <div className="mt-5 grid gap-4 sm:grid-cols-2">
          {INCLUDED.map((item) => (
            <div key={item.title} className="rounded-xl border border-border bg-surface p-5">
              <h3 className="font-semibold">{item.title}</h3>
              <p className="mt-1 text-sm text-muted">{item.body}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="mt-12">
        <h2 className="text-2xl font-bold tracking-tight">How it will work</h2>
        <ol className="mt-5 space-y-4">
          {STEPS.map((step, i) => (
            <li key={step.title} className="flex gap-4">
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-border bg-surface text-sm font-semibold">
                {i + 1}
              </span>
              <div>
                <h3 className="font-semibold">{step.title}</h3>
                <p className="mt-1 text-sm text-muted">{step.body}</p>
              </div>
            </li>
          ))}
        </ol>
      </section>

      <section className="mt-12 rounded-xl border border-border bg-surface p-6 sm:p-8">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="text-2xl font-bold tracking-tight">Personal report</h2>
          <p className="text-muted">Price to be announced · paid in USDC</p>
        </div>
        <p className="mt-3 text-sm text-muted">
          Before payment opens, this page will list the turnaround time, the refund rule, and how the details you send
          us are stored and for how long.
        </p>
        <button
          type="button"
          disabled
          aria-disabled="true"
          className="mt-6 w-full cursor-not-allowed rounded-lg bg-accent/40 px-5 py-3 font-semibold text-white sm:w-auto"
        >
          Coming soon
        </button>
        <p className="mt-3 text-xs text-muted">
          Payments aren&apos;t open yet. Nothing on this page connects to your wallet or collects your information.
        </p>
      </section>
    </div>
  );
}
