import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { Address } from "@/components/Address";
import { MoneyView } from "@/components/money/MoneyView";
import { MONEY_CONFIG } from "@/lib/money/config";
import { isSolanaAddress, shortAddress } from "@/lib/solana";

export async function generateMetadata({ params }: PageProps<"/money/[wallet]">): Promise<Metadata> {
  const { wallet } = await params;
  return { title: `Where's my money · ${shortAddress(wallet)}`, robots: { index: false } };
}

async function MoneyContent({ params, searchParams }: Pick<PageProps<"/money/[wallet]">, "params" | "searchParams">) {
  const { wallet } = await params;
  const { days } = await searchParams;
  if (!isSolanaAddress(wallet)) notFound();
  const n = Number(days);
  const period = (MONEY_CONFIG.periods as readonly number[]).includes(n) ? n : MONEY_CONFIG.periods[0];

  return (
    <>
      <h1 className="mt-2 flex flex-wrap items-center gap-3 text-2xl font-bold">
        Where&apos;s the money in <Address address={wallet} chars={6} className="text-xl" />
      </h1>
      <MoneyView key={`${wallet}:${period}`} wallet={wallet} days={period} />
    </>
  );
}

export default function MoneyPage({ params, searchParams }: PageProps<"/money/[wallet]">) {
  return (
    <div className="mx-auto max-w-4xl px-4 py-10">
      <p className="text-sm font-medium uppercase tracking-widest text-accent">Where&apos;s my money</p>
      <Suspense fallback={<p className="mt-4 text-muted">Loading…</p>}>
        <MoneyContent params={params} searchParams={searchParams} />
      </Suspense>
    </div>
  );
}
