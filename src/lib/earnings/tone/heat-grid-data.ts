import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { COHORT_LABELS, COMPANIES } from "@/lib/data/live/earnings-model";
import { summarise, type GridSummary, type HeatGrid } from "./heat-grid";

// Reads the committed heat grid data. Server-only. It is read at run time rather
// than imported, so TypeScript doesn't have to type a 1 MB file; next.config.mjs
// lists it for the routes that read it, and the Docker image copies data/ whole.

const FILE = path.join(process.cwd(), "data", "earnings-tone", "heat-grid.json");

interface Loaded {
  grid: HeatGrid;
  /** A short hash of the file. */
  version: string;
}

let loaded: Promise<Loaded | null> | undefined;

async function load(): Promise<Loaded | null> {
  try {
    const text = await readFile(FILE, "utf8");
    return { grid: JSON.parse(text) as HeatGrid, version: createHash("sha256").update(text).digest("hex").slice(0, 12) };
  } catch (error) {
    console.error("The earnings heat grid data could not be read:", error instanceof Error ? error.message : error);
    return null;
  }
}

/** The data, read once per server; null when the file is missing or damaged. A failed read is tried again next time. */
export async function heatGrid(): Promise<Loaded | null> {
  loaded ??= load();
  const result = await loaded;
  if (!result || process.env.NODE_ENV === "development") loaded = undefined;
  return result;
}

/** What the page is sent to draw the grid. */
export async function gridSummary(): Promise<GridSummary | null> {
  const data = await heatGrid();
  const profiles = new Set(COMPANIES.map((c) => c.slug));
  if (!data) return null;
  // Group names follow the app's own labels, so a rename (Manufacturers to Broad-line chips) reaches the page without rebuilding the file.
  const named = (key: string, label: string) => (COHORT_LABELS as Record<string, string>)[key] ?? label;
  const grid = { ...data.grid, groups: data.grid.groups.map((g) => ({ ...g, label: named(g.key, g.label) })) };
  return summarise(grid, data.version, (slug) => profiles.has(slug));
}
