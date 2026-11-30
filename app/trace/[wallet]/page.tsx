import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { Address } from "@/components/Address";
import { TraceView } from "@/components/trace/TraceView";
import { isSolanaAddress, shortAddress } from "@/lib/solana";

export async function generateMetadata({ params }: PageProps<"/trace/[wallet]">): Promise<Metadata> {
  const { wallet } = await params;
  return { title: `Trace ${shortAddress(wallet)}`, robots: { index: false } };
}

async function TraceContent({ params, searchParams }: Pick<PageProps<"/trace/[wallet]">, "params" | "searchParams">) {
  const { wallet } = await params;
  const { since } = await searchParams;
  if (!isSolanaAddress(wallet)) notFound();

  return (
    <>
      <h1 className="mt-2 flex flex-wrap items-center gap-3 text-2xl font-bold">
        Funds out of <Address address={wallet} chars={6} className="text-xl" />
      </h1>
      <TraceView
        key={`${wallet}:${since ?? ""}`}
        wallet={wallet}
        since={typeof since === "string" ? since : undefined}
      />
    </>
  );
}

export default function TracePage({ params, searchParams }: PageProps<"/trace/[wallet]">) {
  return (
    <div className="mx-auto max-w-5xl px-4 py-10">
      <p className="text-sm font-medium uppercase tracking-widest text-accent">Trace</p>
      <Suspense fallback={<p className="mt-4 text-muted">Loading…</p>}>
        <TraceContent params={params} searchParams={searchParams} />
      </Suspense>
    </div>
  );
}
