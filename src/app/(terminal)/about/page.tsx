import { PageBody } from "@/components/layout/page-body";
import { PageTitle } from "@/components/ui/page-title";
import { StoryCard } from "@/components/about/story-card";
import { FoundationList } from "@/components/about/foundation-list";
import { MarkAboutSeen } from "@/components/about/mark-seen";

export const metadata = { title: "About" };

// What the app is, for demos and onboarding: one worked example, then the four
// cornerstones it is built on. Design brief: docs/design/pages/about.md.
export default function AboutPage() {
  return (
    <PageBody>
      <PageTitle
        title="About Market Intelligence"
        subtitle="Four cornerstones in one place. Here is what that looks like on an ordinary Tuesday."
      />
      <StoryCard />
      <FoundationList />
      <p className="border-t border-hairline pt-3 text-caption text-ink-muted">Every number shows its source and date.</p>
      <MarkAboutSeen />
    </PageBody>
  );
}
