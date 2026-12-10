// Which company a slide package is built for (src/lib/deck/packages.ts): none, or for
// the Supplier QBR, one of the app's suppliers. Pure, so the route's refusals are tested.
import { COMPANIES, roleOf, type Company } from "@/lib/data/live/earnings-model";
import { packageOf, type PackageId } from "./packages";

/** The suppliers a Supplier QBR can be built for: every company whose role is supplier. */
export const SUPPLIERS: Company[] = COMPANIES.filter((c) => roleOf(c) === "supplier");

export type PackageStart = { ok: true; company?: Company } | { ok: false; status: 400 | 404; message: string };

export function packageStart(id: PackageId, companySlug?: string): PackageStart {
  const pkg = packageOf(id);
  if (!pkg.needsSupplier) return { ok: true };
  if (!companySlug) return { ok: false, status: 400, message: `${pkg.name} needs a supplier.` };
  const company = SUPPLIERS.find((c) => c.slug === companySlug);
  return company ? { ok: true, company } : { ok: false, status: 404, message: `No supplier called "${companySlug}" in the app.` };
}
