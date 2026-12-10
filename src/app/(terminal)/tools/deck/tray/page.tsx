import { PageBody } from "@/components/layout/page-body";
import { PageTitle } from "@/components/ui/page-title";
import { TrayReview } from "@/components/deck/tray-review";
import { AUDIENCES, type Audience } from "@/lib/deck/outline";

// Add to deck, the review page (docs/design/deck-tray, mockups 3 and 4): the
// slides collected with Add to deck, put in order with the reader's point for
// each, then shipped as an Avnet PowerPoint or a PDF. The tray is kept in the
// browser, so the page is drawn there.

export const metadata = { title: "Review your deck" };

const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);

export default async function TrayPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  // A slide package opens the review with its deck's name and audience; anything else is ignored.
  const q = await searchParams;
  const title = one(q.title)?.trim().slice(0, 120) || undefined;
  const audience = AUDIENCES.find((a) => a.value === one(q.audience))?.value as Audience | undefined;
  return (
    <PageBody>
      <PageTitle
        title="Review your deck"
        subtitle="The slides you added, in the order they'll ship"
        breadcrumb={[{ label: "Pitch Deck Builder", href: "/tools/deck" }, { label: "Review your deck" }]}
      />
      <TrayReview start={{ title, audience }} />
    </PageBody>
  );
}
