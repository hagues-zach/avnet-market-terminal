// A Pitch Deck Builder view as a tray item: what Add to deck on a page's own view
// adds (/api/deck/preview) and what a slide package puts in for a view
// (src/lib/deck/packages-build.ts). Server-only.
import { hrefOf, slide, type Start } from "./outline";
import { previewFor } from "./preview";
import { viewItemId, type TrayItem } from "./tray";
import type { SlideId } from "./outline";

export type ViewItem = Omit<TrayItem, "addedAt" | "included">;

/**
 * The view's slide as a tray item; "unavailable" when this start can't make it,
 * "failed" when its data couldn't be loaded (the tray never holds an error).
 */
export async function viewItem(id: SlideId, start: Start): Promise<ViewItem | "unavailable" | "failed"> {
  const preview = await previewFor(id, start);
  if (!preview) return "unavailable";
  if (preview.error) return "failed";
  const s = slide(id);
  return {
    id: viewItemId(id, start.company?.slug),
    kind: "view",
    title: start.company && !s.title.includes(start.company.name) ? `${start.company.name}: ${s.title}` : s.title,
    from: { page: s.from, href: hrefOf(id, start) ?? "/tools/deck" },
    preview: { ...preview, hookups: preview.hookups ?? s.hookups },
  };
}
