/** Well-known Solana mints (public, canonical token mints, not wallet labels). */
export const SOL_MINT = "SOL";

const KNOWN_MINTS: Record<string, { symbol: string; stable?: boolean }> = {
  EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v: { symbol: "USDC", stable: true },
  Es9vMFrzaCERmJfrF4H2FYD4KCoNkY11McCe8BenwNYB: { symbol: "USDT", stable: true },
  So11111111111111111111111111111111111111112: { symbol: "wSOL" },
};

export function tokenSymbol(mint: string): string {
  if (mint === SOL_MINT) return "SOL";
  return KNOWN_MINTS[mint]?.symbol ?? `${mint.slice(0, 4)}…`;
}

/** Our own symbol for a well-known mint, which wins over CoinGecko's (wrapped SOL reads "SOL" there). */
export function knownSymbol(mint: string): string | undefined {
  return KNOWN_MINTS[mint]?.symbol;
}

export function isStable(mint: string): boolean {
  return KNOWN_MINTS[mint]?.stable === true;
}

export function formatAmount(amount: number, mint: string): string {
  const digits = mint === SOL_MINT || mint === "So11111111111111111111111111111111111111112" ? 4 : isStable(mint) ? 2 : 4;
  // Dust would round to "0", which reads as "nothing was sent".
  const smallest = 10 ** -digits;
  if (amount > 0 && amount < smallest) return `<${smallest.toFixed(digits)} ${tokenSymbol(mint)}`;
  return `${amount.toLocaleString("en-US", { maximumFractionDigits: digits })} ${tokenSymbol(mint)}`;
}
