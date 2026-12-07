import { MoneyForm } from "@/components/MoneyForm";
import { TraceForm } from "@/components/TraceForm";

export default function Home() {
  return (
    <div className="mx-auto max-w-3xl px-4 py-20">
      <p className="text-sm font-medium uppercase tracking-widest text-accent">For any Solana wallet</p>
      <h1 className="mt-3 text-4xl font-bold tracking-tight sm:text-5xl">Know where your money goes.</h1>
      <p className="mt-4 text-lg text-muted">
        See what your wallet is worth, what you spent the most on, and which tokens are junk you can&apos;t sell. In
        plain English, no spreadsheets.
      </p>

      <MoneyForm />

      <section id="trace" className="mt-16 scroll-mt-6 rounded-lg border border-border bg-surface p-6">
        <p className="text-sm font-medium uppercase tracking-widest text-accent">Wallet drained?</p>
        <h2 className="mt-2 text-2xl font-bold">Ravens never forget a face.</h2>
        <p className="mt-2 text-muted">
          Paste a drained wallet. Raven Tracer follows the funds up to four hops, labels where they landed (exchange,
          bridge, mixer, known drainer), and gives you a report you can post in your Discord.
        </p>
        <TraceForm />
      </section>
    </div>
  );
}
