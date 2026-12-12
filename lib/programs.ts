import data from "@/lib/trace/programs.json";
import type { BridgeName, WalletLabel } from "@/lib/trace/types";

export type ProgramKind = "system" | "dex" | "aggregator" | "launchpad" | "bridge";
export type KnownProgram = { id: string; name: string; kind: ProgramKind; source: string; bridge?: BridgeName };

const BY_ID = new Map<string, KnownProgram>((data.programs as KnownProgram[]).map((p) => [p.id, p]));

/** A known program at `address` as a label, or undefined. Programs are never followed as suspects. */
export function programLabel(address: string): WalletLabel | undefined {
  const p = BY_ID.get(address);
  if (!p) return undefined;
  return {
    name: p.name,
    labelType: p.kind === "bridge" ? "bridge" : "protocol",
    reasonCodes: p.kind === "bridge" ? ["BR01"] : [],
    sourceUrl: p.source,
    origin: "program",
  };
}

/** The bridge a program belongs to, if it's a known bridge program. */
export function bridgeOfProgram(programId: string): BridgeName | undefined {
  return BY_ID.get(programId)?.bridge;
}
