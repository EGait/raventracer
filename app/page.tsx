import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { ExampleWallet, Examples } from "@/components/ExampleWallet";
import { MoneyForm } from "@/components/MoneyForm";
import { TraceForm } from "@/components/TraceForm";
import { toHomeTab } from "@/lib/homeTabs";
import { pageMetadata } from "@/lib/seo";

// ?tab=money and ?tab=trace show parts of this page, so they all point search engines at "/".
export const metadata: Metadata = pageMetadata("/");

type Variant = "page" | "card";

/** One feature's intro, form and example: the whole page on its own tab, a card on the plain home page. */
function Feature({ variant, eyebrow, title, blurb, children }: {
  variant: Variant;
  eyebrow: string;
  title: string;
  blurb: string;
  children: React.ReactNode;
}) {
  const card = variant === "card";
  return (
    // Side by side, each card spans 4 rows of a shared subgrid (eyebrow, title, blurb, form),
    // so the inputs and buttons in both cards start at the same height.
    <section
      className={
        card
          ? "flex flex-col rounded-xl border border-border bg-surface p-6 sm:p-8 md:row-span-4 md:grid md:grid-rows-subgrid md:gap-0"
          : undefined
      }
    >
      <p className="text-sm font-medium uppercase tracking-widest text-accent">{eyebrow}</p>
      {card ? (
        <h2 className="mt-2 text-2xl font-bold tracking-tight">{title}</h2>
      ) : (
        <h1 className="mt-3 text-4xl font-bold tracking-tight sm:text-5xl">{title}</h1>
      )}
      <p className={card ? "mt-2 text-sm leading-relaxed text-muted" : "mt-4 text-lg text-muted"}>
        {blurb}
        {/* The home page intro already says this once for both cards. */}
        {!card && " Download the result as a PDF or CSV."}
      </p>
      <div className="flex flex-col">{children}</div>
    </section>
  );
}

function MoneyFeature({ variant }: { variant: Variant }) {
  return (
    <Feature
      variant={variant}
      eyebrow={variant === "card" ? "Your spending" : "For any Solana wallet"}
      title="Know where your money goes."
      blurb="See what your wallet is worth, what you spent the most on, and which tokens are junk you can't sell. In plain English."
    >
      <MoneyForm />
      <Examples>
        <ExampleWallet
          target="money"
          address="8WRCJ3FnU2yrxDVhJ8T6a2UpDfCpUXwa6xUaXgDo2YfA"
          href="/money/8WRCJ3FnU2yrxDVhJ8T6a2UpDfCpUXwa6xUaXgDo2YfA?days=30"
          label="See its last 30 days"
        />
      </Examples>
    </Feature>
  );
}

function TraceFeature({ variant }: { variant: Variant }) {
  return (
    <Feature
      variant={variant}
      eyebrow="Drained or hacked?"
      title="Ravens never forget a face."
      blurb="Follow a drained wallet's funds up to four hops and see which exchange to report to. Or map where any wallet's money went."
    >
      <TraceForm />
      <Examples>
        <ExampleWallet
          target="trace"
          date="2026-04-28"
          address="J3UHdzqU8q38SjDtFcprcrt9d8Fv8w2NxMbxkc8AAYLG"
          href="/trace/J3UHdzqU8q38SjDtFcprcrt9d8Fv8w2NxMbxkc8AAYLG?since=1777334400"
          label="Trace it from 28 Apr 2026"
        />
        <ExampleWallet
          tag="Bridged to Ethereum"
          target="trace"
          date="2026-12-11"
          address="9dpS81HNtoVnQFQPwZwKTbC5FgSSGofujaqVMSMPjQGg"
          href="/trace/9dpS81HNtoVnQFQPwZwKTbC5FgSSGofujaqVMSMPjQGg?since=1796989571"
          label="Trace it from 11 Dec 2026"
        />
      </Examples>
    </Feature>
  );
}

/** A full-width strip pointing at the paid report preview, kept out of the free tools' cards. */
function ReportTeaser() {
  return (
    <Link
      href="/report"
      className="group mt-6 flex flex-col gap-3 rounded-xl border border-accent/30 bg-accent/5 p-5 transition-colors hover:border-accent/60 sm:flex-row sm:items-center sm:justify-between sm:px-8"
    >
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:gap-4">
        <span className="w-fit rounded-full border border-accent/40 bg-accent/10 px-3 py-1 text-xs font-semibold uppercase tracking-widest text-accent">
          Coming soon
        </span>
        <p className="text-muted">
          <span className="font-semibold text-foreground">Personal report.</span> Your trace written up for an exchange or the police.
        </p>
      </div>
      <span className="shrink-0 font-medium text-accent group-hover:underline">See what&apos;s in it →</span>
    </Link>
  );
}

/** The plain home page: a short intro, then both tools as equal cards (side by side on wide screens). */
function BothFeatures() {
  return (
    <div className="mx-auto max-w-5xl px-4 py-16 sm:py-20">
      <div className="max-w-3xl">
        <p className="text-sm font-medium uppercase tracking-widest text-accent">For any Solana wallet</p>
        <h1 className="mt-3 text-4xl font-bold tracking-tight sm:text-5xl">See where Solana money goes. Yours, or stolen.</h1>
        <p className="mt-4 text-lg text-muted">
          Two free tools. Paste any wallet address or .sol name; no wallet connection, nothing to sign. Download any result as a PDF or CSV.
        </p>
      </div>
      <div className="mt-10 grid gap-6 md:grid-cols-2">
        <MoneyFeature variant="card" />
        <TraceFeature variant="card" />
      </div>
      <ReportTeaser />
    </div>
  );
}

/** The plain home page shows both; ?tab=money or ?tab=trace shows only that one, so links and refreshes keep it. */
async function SelectedTab({ searchParams }: Pick<PageProps<"/">, "searchParams">) {
  const tab = toHomeTab((await searchParams).tab);
  if (!tab) return <BothFeatures />;
  return (
    <div className="mx-auto max-w-3xl px-4 py-20">
      {tab === "money" ? (
        <MoneyFeature variant="page" />
      ) : (
        <>
          <TraceFeature variant="page" />
          <div className="mt-10">
            <ReportTeaser />
          </div>
        </>
      )}
    </div>
  );
}

export default function Home({ searchParams }: PageProps<"/">) {
  return (
    <Suspense>
      <SelectedTab searchParams={searchParams} />
    </Suspense>
  );
}
