import { NextResponse } from "next/server";
import { isPackageId } from "@/lib/deck/packages";
import { buildPackage } from "@/lib/deck/packages-build";

// Slide packages (docs/handoffs/deck-packages.md): ?id=market-outlook, or
// ?id=supplier-qbr&company=microchip, as the tray items the Pitch Deck Builder loads
// in one click, with the slides that were left out and why. Never calls Claude.

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const params = new URL(req.url).searchParams;
  const id = params.get("id") ?? "";
  if (!isPackageId(id)) return new NextResponse("No such slide package.", { status: 400 });
  const r = await buildPackage(id, params.get("company") || undefined);
  if (!r.ok) return new NextResponse(r.message, { status: r.status });
  if (!r.items.length) return new NextResponse("None of this package's slides could be loaded just now. Try again in a few minutes.", { status: 503 });
  return NextResponse.json({ items: r.items, skipped: r.skipped }, { headers: { "cache-control": "no-store" } });
}
