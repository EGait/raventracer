import type { BridgeHandoff } from "../trace/types.ts";

/** What a bridge API said about one source transaction. */
export type Resolution = Pick<BridgeHandoff, "status" | "dest" | "resolvedBy" | "explorerUrl">;

/** Looks up a Solana source transaction. Null means "this API doesn't know it": try the next one. */
export type Resolver = (signature: string, deadline: number) => Promise<Resolution | null>;
