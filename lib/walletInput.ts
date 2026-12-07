import { isSolanaAddress } from "@/lib/solana";

/** Turns what someone typed (an address or a .sol name) into a wallet address, or an error to show them. */
export async function toWalletAddress(input: string): Promise<{ address: string } | { error: string }> {
  const v = input.trim();
  if (isSolanaAddress(v)) return { address: v };
  if (/\.sol$/i.test(v)) {
    try {
      const res = await fetch(`/api/resolve?name=${encodeURIComponent(v)}`);
      const body = (await res.json()) as { address?: string; error?: string };
      return body.address ? { address: body.address } : { error: body.error ?? `Couldn't look up ${v}.` };
    } catch {
      return { error: `Couldn't look up ${v} right now. Try the wallet address instead.` };
    }
  }
  return { error: "That doesn't look like a Solana wallet address or a .sol name." };
}
