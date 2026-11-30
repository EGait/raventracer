import { TraceForm } from "@/components/TraceForm";

export default function Home() {
  return (
    <div className="mx-auto max-w-3xl px-4 py-20">
      <p className="text-sm font-medium uppercase tracking-widest text-accent">Solana stolen funds tracer</p>
      <h1 className="mt-3 text-4xl font-bold tracking-tight sm:text-5xl">Ravens never forget a face.</h1>
      <p className="mt-4 text-lg text-muted">
        Paste a drained wallet. Ravenmark follows the funds up to four hops, labels where they landed (exchange,
        bridge, mixer, known drainer), and gives you a report you can post in your Discord.
      </p>

      <TraceForm />

      <ul className="mt-12 grid gap-4 text-sm sm:grid-cols-3">
        <li className="rounded-lg border border-border bg-surface p-4">
          <p className="font-semibold">Trace</p>
          <p className="mt-1 text-muted">SOL, SPL token and NFT outflows, hop by hop, with a flow graph and timeline.</p>
        </li>
        <li className="rounded-lg border border-border bg-surface p-4">
          <p className="font-semibold">Report</p>
          <p className="mt-1 text-muted">A public incident page, built to screenshot into Discord.</p>
        </li>
        <li className="rounded-lg border border-border bg-surface p-4">
          <p className="font-semibold">Watchlist</p>
          <p className="mt-1 text-muted">Confirmed drainer wallets alert every community that registers.</p>
        </li>
      </ul>
    </div>
  );
}
