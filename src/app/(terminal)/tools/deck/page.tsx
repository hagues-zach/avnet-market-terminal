import { parseStart } from "@/lib/deck/outline";
import { SUPPLIERS } from "@/lib/deck/package-start";
import { PageBody } from "@/components/layout/page-body";
import { PageTitle } from "@/components/ui/page-title";
import { DeckBuilder } from "@/components/deck/builder";

// Pitch Deck Builder: ready-made decks that load into the Add to deck tray in one
// click, and the library of every view the app can put on a slide. The deck is
// ordered and exported from the tray review. ?company=<supplier> opens the Supplier
// QBR card on that supplier (the Build a pitch links on profiles and QBR Prep).

export const dynamic = "force-dynamic";

const SUPPLIER_OPTIONS = SUPPLIERS.map((c) => ({ slug: c.slug, name: c.name })).sort((a, b) => a.name.localeCompare(b.name));

export default async function DeckPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const start = parseStart(await searchParams);
  const supplier = SUPPLIERS.some((c) => c.slug === start.company?.slug) ? start.company?.slug : undefined;
  return (
    <PageBody>
      <PageTitle title="Pitch Deck Builder" subtitle="Ready-made decks and every slide the app can make, each marked live or mock" />
      <DeckBuilder key={supplier ?? ""} start={start} suppliers={SUPPLIER_OPTIONS} supplier={supplier} />
    </PageBody>
  );
}
