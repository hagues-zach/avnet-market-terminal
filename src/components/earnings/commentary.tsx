import { gridSummary } from "@/lib/earnings/tone/heat-grid-data";
import { ButtonLink } from "@/components/ui/button";
import { Panel } from "@/components/ui/panel";
import { EmptyState } from "@/components/ui/states";
import { CommentaryBoard } from "./commentary-board";

/** Server component: what managements said in their earnings releases, company by quarter. */
export async function CommentaryView() {
  const summary = await gridSummary();
  if (!summary)
    return (
      <Panel deck={null}>
        <EmptyState
          title="The commentary isn't available here yet"
          body="Its data file is missing or couldn't be read on this server. The season and leaderboard still work."
          action={<ButtonLink href="/earnings">Go to the season</ButtonLink>}
        />
      </Panel>
    );
  return <CommentaryBoard s={summary} />;
}
