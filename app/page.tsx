import Link from "next/link";
import { Suspense } from "react";
import { ExampleWallet } from "@/components/ExampleWallet";
import { MoneyForm } from "@/components/MoneyForm";
import { TraceForm } from "@/components/TraceForm";
import { toHomeTab } from "@/lib/homeTabs";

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
    <section className={card ? "flex flex-col rounded-xl border border-border bg-surface p-6 sm:p-8" : undefined}>
      <p className="text-sm font-medium uppercase tracking-widest text-accent">{eyebrow}</p>
      {card ? (
        <h2 className="mt-2 text-2xl font-bold tracking-tight">{title}</h2>
      ) : (
        <h1 className="mt-3 text-4xl font-bold tracking-tight sm:text-5xl">{title}</h1>
      )}
      <p className={card ? "mt-2 text-muted" : "mt-4 text-lg text-muted"}>{blurb}</p>
      {children}
    </section>
  );
}

function MoneyFeature({ variant }: { variant: Variant }) {
  return (
    <Feature
      variant={variant}
      eyebrow={variant === "card" ? "Your spending" : "For any Solana wallet"}
      title="Know where your money goes."
      blurb="See what your wallet is worth, what you spent the most on, and which tokens are junk you can't sell. In plain English, no spreadsheets."
    >
      <MoneyForm />
      <ExampleWallet
        address="8WRCJ3FnU2yrxDVhJ8T6a2UpDfCpUXwa6xUaXgDo2YfA"
        href="/money/8WRCJ3FnU2yrxDVhJ8T6a2UpDfCpUXwa6xUaXgDo2YfA?days=30"
        label="See its last 30 days"
      />
    </Feature>
  );
}

function TraceFeature({ variant }: { variant: Variant }) {
  return (
    <Feature
      variant={variant}
      eyebrow="Wallet drained?"
      title="Ravens never forget a face."
      blurb="Paste a drained wallet. Raven Tracer follows the funds up to four hops, labels where they landed (exchange, bridge, mixer, known drainer), prices what was taken, and shows you which exchange to report it to."
    >
      <TraceForm />
      <ExampleWallet
        address="J3UHdzqU8q38SjDtFcprcrt9d8Fv8w2NxMbxkc8AAYLG"
        href="/trace/J3UHdzqU8q38SjDtFcprcrt9d8Fv8w2NxMbxkc8AAYLG?since=1777334400"
        label="Trace it from 28 Apr 2026"
      />
      <p className="mt-3 text-sm text-muted">
        Want it written up for an exchange or the police?{" "}
        <Link href="/report" className="font-medium text-accent hover:underline">
          Personal report, coming soon →
        </Link>
      </p>
    </Feature>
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
          Two free tools. Paste any wallet address or .sol name; no wallet connection, nothing to sign.
        </p>
      </div>
      <div className="mt-10 grid gap-6 md:grid-cols-2">
        <MoneyFeature variant="card" />
        <TraceFeature variant="card" />
      </div>
    </div>
  );
}

/** The plain home page shows both; ?tab=money or ?tab=trace shows only that one, so links and refreshes keep it. */
async function SelectedTab({ searchParams }: Pick<PageProps<"/">, "searchParams">) {
  const tab = toHomeTab((await searchParams).tab);
  if (!tab) return <BothFeatures />;
  return (
    <div className="mx-auto max-w-3xl px-4 py-20">
      {tab === "money" ? <MoneyFeature variant="page" /> : <TraceFeature variant="page" />}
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
