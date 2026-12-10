"use client";

import Link from "next/link";
import { useId, useState } from "react";
import { Layers } from "lucide-react";
import { mockSlides, PACKAGES, type DeckPackage } from "@/lib/deck/packages";
import { Button } from "@/components/ui/button";
import { DataChip } from "@/components/ui/chip";
import { cn } from "@/lib/utils";
import { useTray, type NewTrayItem } from "./tray-provider";

// Slide packages (docs/handoffs/deck-packages.md): ready-made decks that load into
// the Add to deck tray in one click. The slides are built on the server
// (/api/deck/package) from the cards' own builders. When the tray already has
// slides, the card asks whether to replace them or add to them, in place, so
// nothing collected by hand is lost without saying so.

const LABEL = "font-display text-label uppercase text-ink-muted";
const link = "text-ink underline underline-offset-2 hover:text-ink-muted";
const field = "h-control border border-hairline bg-surface px-2.5 text-body-sm text-ink";

interface Skipped {
  label: string;
  reason: string;
}

type State =
  | { kind: "idle" }
  | { kind: "choose" }
  | { kind: "loading" }
  | { kind: "done"; added: number; already: number; overLimit: number; skipped: Skipped[] }
  | { kind: "error"; message: string };

export function DeckPackages({ suppliers, supplier }: { suppliers: { slug: string; name: string }[]; supplier?: string }) {
  const uid = useId();
  return (
    <section aria-labelledby={`${uid}-packages`} className="rounded-sm border border-hairline bg-surface px-4 py-3">
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <h2 id={`${uid}-packages`} className="font-display text-card-title text-ink">
          Ready-made decks
        </h2>
        <p className="text-caption text-ink-muted">
          One click puts a whole deck in your tray. Reorder it, add Claude&apos;s commentary and export it from{" "}
          <Link href="/tools/deck/tray" className={link}>
            the review page
          </Link>
          .
        </p>
      </div>
      <ul className="mt-3 grid grid-cols-1 gap-3 md:grid-cols-2 2xl:grid-cols-3">
        {PACKAGES.map((p) => (
          <li key={p.id} className="flex min-w-0">
            <PackageCard pkg={p} suppliers={suppliers} initialSupplier={p.needsSupplier ? supplier : undefined} />
          </li>
        ))}
      </ul>
    </section>
  );
}

function PackageCard({ pkg, suppliers, initialSupplier }: { pkg: DeckPackage; suppliers: { slug: string; name: string }[]; initialSupplier?: string }) {
  const uid = useId();
  const { items, ready, addMany } = useTray();
  const [state, setState] = useState<State>({ kind: "idle" });
  const [supplier, setSupplier] = useState(initialSupplier && suppliers.some((s) => s.slug === initialSupplier) ? initialSupplier : "");
  const mock = mockSlides(pkg);
  const busy = state.kind === "loading";
  const needsPick = pkg.needsSupplier && !supplier;
  const supplierName = suppliers.find((s) => s.slug === supplier)?.name;
  const title = pkg.needsSupplier && supplierName ? `${supplierName} ${pkg.deckTitle.toLowerCase()}` : pkg.deckTitle;
  const reviewHref = `/tools/deck/tray?${new URLSearchParams({ title, audience: pkg.deckAudience })}`;

  const load = async (mode: "replace" | "add") => {
    setState({ kind: "loading" });
    try {
      const q = new URLSearchParams({ id: pkg.id });
      if (pkg.needsSupplier) q.set("company", supplier);
      const res = await fetch(`/api/deck/package?${q}`);
      if (!res.ok) throw new Error((await res.text()) || "The package couldn't be built just now. Try again in a minute.");
      const body = (await res.json()) as { items: NewTrayItem[]; skipped: Skipped[] };
      const r = addMany(body.items, mode);
      if (!r) throw new Error("A slide in this package didn't fit the deck, so nothing was loaded.");
      setState({ kind: "done", added: r.added, already: r.duplicates, overLimit: r.overLimit, skipped: body.skipped });
    } catch (e) {
      setState({ kind: "error", message: e instanceof Error && e.message ? e.message : "The package couldn't be built just now. Try again in a minute." });
    }
  };

  // An empty tray loads at once; a tray with slides asks first.
  const start = () => (items.length ? setState({ kind: "choose" }) : load("replace"));

  return (
    <article aria-labelledby={`${uid}-name`} className="flex w-full flex-col border border-hairline px-3 py-3">
      <header className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h3 id={`${uid}-name`} className="text-balance font-display text-card-title text-ink">
            {pkg.name}
          </h3>
          <p className={LABEL}>{pkg.audience}</p>
        </div>
        <DataChip
          status={mock ? "mock" : "live"}
          title={mock ? `${mock} of ${pkg.slides.length} slides use mock data until Avnet's sources are hooked up` : "Every slide is on live data"}
        />
      </header>

      <p className="mt-2 text-body-sm text-ink">{pkg.summary}</p>

      <details className="group mt-2">
        <summary className="inline-flex min-h-6 cursor-pointer items-center text-caption text-ink-muted underline-offset-2 hover:text-ink hover:underline [@media(pointer:coarse)]:min-h-11">
          {pkg.slides.length} slides{mock ? `, ${mock} on mock data` : ""}
          <span className="sr-only group-open:hidden">, show them</span>
        </summary>
        <ol className="mt-1 list-decimal space-y-0.5 pl-5 text-caption tabular-nums text-ink">
          {pkg.slides.map((s) => (
            <li key={s.ref}>{s.label}</li>
          ))}
        </ol>
      </details>

      {/* Pushes the controls to the card's foot, so a row of cards lines its buttons up. */}
      <div className="mt-auto pt-3">
        {pkg.needsSupplier && (
          <label className="mb-2 flex flex-col gap-0.5">
            <span className={LABEL}>Supplier</span>
            <select
              name={`${pkg.id}-supplier`}
              autoComplete="off"
              value={supplier}
              onChange={(e) => {
                setSupplier(e.target.value);
                setState({ kind: "idle" });
              }}
              disabled={busy}
              className={cn(field, "w-full [@media(pointer:coarse)]:h-11")}
            >
              <option value="">Choose a supplier</option>
              {suppliers.map((s) => (
                <option key={s.slug} value={s.slug}>
                  {s.name}
                </option>
              ))}
            </select>
          </label>
        )}

        {state.kind === "choose" ? (
          <div role="group" aria-labelledby={`${uid}-choose`} className="space-y-2">
            <p id={`${uid}-choose`} className="text-body-sm text-ink">
              Your deck already has {items.length} {items.length === 1 ? "slide" : "slides"}.
            </p>
            <div className="flex flex-wrap gap-2">
              <Button variant="primary" onClick={() => load("replace")} autoFocus>
                Replace my deck
              </Button>
              <Button onClick={() => load("add")}>Add to it</Button>
              <Button variant="ghost" onClick={() => setState({ kind: "idle" })}>
                Cancel
              </Button>
            </div>
          </div>
        ) : (
          <Button
            variant="primary"
            onClick={start}
            disabled={!ready || busy || needsPick}
            aria-busy={busy}
            aria-describedby={`${uid}-status`}
            className="w-full justify-center [@media(pointer:coarse)]:h-11"
          >
            <Layers className="h-4 w-4" strokeWidth={1.5} aria-hidden />
            {busy ? `Building ${pkg.slides.length} slides…` : needsPick ? "Choose a supplier first" : "Load into my deck"}
          </Button>
        )}

        <div id={`${uid}-status`} aria-live="polite" className="mt-2 text-caption empty:hidden">
          {state.kind === "done" && <Loaded state={state} total={items.length} reviewHref={reviewHref} />}
          {state.kind === "error" && <p className="text-negative">{state.message}</p>}
        </div>
      </div>
    </article>
  );
}

function Loaded({ state, total, reviewHref }: { state: Extract<State, { kind: "done" }>; total: number; reviewHref: string }) {
  const notes = [
    state.already ? `${state.already} already in the deck` : "",
    state.overLimit ? `${state.overLimit} didn't fit: the deck holds 25` : "",
  ].filter(Boolean);
  return (
    <div className="space-y-1 text-ink">
      <p>
        {state.added ? `Loaded ${state.added} ${state.added === 1 ? "slide" : "slides"}` : "Nothing new to load"}
        {notes.length ? ` (${notes.join("; ")})` : ""}. Your deck has {total} now.{" "}
        <Link href={reviewHref} className={cn(link, "font-semibold")}>
          Review your deck
        </Link>
      </p>
      {state.skipped.length > 0 && (
        <p className="text-ink-muted">
          Left out: {state.skipped.map((s) => `${s.label} (${s.reason.replace(/\.$/, "").toLowerCase()})`).join("; ")}.
        </p>
      )}
    </div>
  );
}
