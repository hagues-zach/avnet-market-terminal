import { heatGrid } from "@/lib/earnings/tone/heat-grid-data";

// The releases behind the Earnings commentary grid: each topic's summary and
// checked quote, the guidance, the distributor mentions and the sec.gov link.
// Too big to send with the page (about 900 KB before compression), so the grid
// asks for it once it's on screen. Behind the site password like every page.
// The page asks by version, so a browser keeps its copy until the data changes.

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const data = await heatGrid();
  if (!data) return Response.json({ error: "The commentary data isn't available on this server." }, { status: 503, headers: { "cache-control": "no-store" } });
  const current = new URL(req.url).searchParams.get("v") === data.version;
  return Response.json(
    { version: data.version, releases: data.grid.releases },
    { headers: { "cache-control": current ? "private, max-age=31536000, immutable" : "private, no-store" } },
  );
}
