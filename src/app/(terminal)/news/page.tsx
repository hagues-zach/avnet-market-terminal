import { getNewsAngles, getStoredAngles } from "@/lib/ai/news-angles";
import { getLiveNews } from "@/lib/data/live/news";
import { PageBody } from "@/components/layout/page-body";
import { PageTitle } from "@/components/ui/page-title";
import { DataChip } from "@/components/ui/chip";
import { NewsPage } from "@/components/news/news-page";
import { AboutNotice } from "@/components/news/about-notice";

// Rendered per request. The feeds themselves are held for 15 minutes in the fetch
// cache (REVALIDATE_SECONDS in the news adapter), so this doesn't refetch them.
export const dynamic = "force-dynamic";

export default async function MarketNewsPage() {
  const data = await getLiveNews();
  const storedAngles = await getStoredAngles(data.articles);
  const live = data.sources.filter((s) => s.ok).length;

  return (
    <PageBody>
      <PageTitle
        title="Market News"
        actions={
          <DataChip
            status="live"
            label={`${live} of ${data.sources.length} sources`}
            title={`Responding: ${data.sources
              .filter((s) => s.ok)
              .map((s) => s.outlet)
              .join(", ")}`}
          />
        }
      />
      <AboutNotice />
      {/* Not awaited: stored ratings show straight away and Claude's new ones stream in behind them. */}
      <NewsPage data={data} storedAngles={storedAngles} anglesPromise={getNewsAngles(data.articles)} />
    </PageBody>
  );
}
