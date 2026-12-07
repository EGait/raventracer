import { NextResponse, type NextRequest } from "next/server";
import { isSolName, resolveSolName } from "@/lib/sns";

/** GET /api/resolve?name=<something.sol> → { address } */
export async function GET(req: NextRequest) {
  const name = req.nextUrl.searchParams.get("name")?.trim() ?? "";
  if (!isSolName(name)) return NextResponse.json({ error: "Not a .sol name." }, { status: 400 });
  const address = await resolveSolName(name);
  if (!address) return NextResponse.json({ error: `${name} isn't registered to a wallet.` }, { status: 404 });
  return NextResponse.json({ address });
}
