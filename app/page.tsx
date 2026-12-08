import { Suspense } from "react";
import { ExampleWallet } from "@/components/ExampleWallet";
import { MoneyForm } from "@/components/MoneyForm";
import { TraceForm } from "@/components/TraceForm";
import { toHomeTab } from "@/lib/homeTabs";

function MoneyTab() {
  return (
    <section>
      <p className="text-sm font-medium uppercase tracking-widest text-accent">For any Solana wallet</p>
      <h1 className="mt-3 text-4xl font-bold tracking-tight sm:text-5xl">Know where your money goes.</h1>
      <p className="mt-4 text-lg text-muted">
        See what your wallet is worth, what you spent the most on, and which tokens are junk you can&apos;t sell. In
        plain English, no spreadsheets.
      </p>
      <MoneyForm />
      <ExampleWallet
        address="8WRCJ3FnU2yrxDVhJ8T6a2UpDfCpUXwa6xUaXgDo2YfA"
        href="/money/8WRCJ3FnU2yrxDVhJ8T6a2UpDfCpUXwa6xUaXgDo2YfA?days=30"
        label="See its last 30 days"
      />
    </section>
  );
}

function TraceTab() {
  return (
    <section>
      <p className="text-sm font-medium uppercase tracking-widest text-accent">Wallet drained?</p>
      <h1 className="mt-3 text-4xl font-bold tracking-tight sm:text-5xl">Ravens never forget a face.</h1>
      <p className="mt-4 text-lg text-muted">
        Paste a drained wallet. Raven Tracer follows the funds up to four hops, labels where they landed (exchange,
        bridge, mixer, known drainer), prices what was taken, and shows you which exchange to report it to.
      </p>
      <TraceForm />
      <ExampleWallet
        address="J3UHdzqU8q38SjDtFcprcrt9d8Fv8w2NxMbxkc8AAYLG"
        href="/trace/J3UHdzqU8q38SjDtFcprcrt9d8Fv8w2NxMbxkc8AAYLG?since=1777334400"
        label="Trace it from 28 Apr 2026"
      />
    </section>
  );
}

/** Only the tab named in ?tab= renders (Spending by default), so links and refreshes open the right one. */
async function SelectedTab({ searchParams }: Pick<PageProps<"/">, "searchParams">) {
  const tab = toHomeTab((await searchParams).tab);
  return tab === "trace" ? <TraceTab /> : <MoneyTab />;
}

export default function Home({ searchParams }: PageProps<"/">) {
  return (
    <div className="mx-auto max-w-3xl px-4 py-20">
      <Suspense>
        <SelectedTab searchParams={searchParams} />
      </Suspense>
    </div>
  );
}
