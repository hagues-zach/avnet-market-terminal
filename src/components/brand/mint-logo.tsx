import { cn } from "@/lib/utils";

/**
 * MINT (Avnet Market Intelligence) logo from the MINT logo kit
 * (assets/brand/mint). The mark is always Avnet Green; the wordmark is
 * outlined Oswald in currentColor, so one component covers the primary (ink on
 * light), reverse (white on dark) and monochrome versions. Inline SVG: no image
 * request and nothing for the auth middleware to let through.
 *
 * Kit rules: keep it apart from the Avnet corporate logo, never recolour the
 * mark, stretch it or add a tagline.
 */
const MARK = "M0 96V36L30 12L49 40L33 52L26 42L20 47V96Z M42 65L91 0V96H71V56L58 73Z";
const GREEN = "#41C363";

export function MintLogo({
  variant = "lockup",
  className,
  title = "MINT, Avnet Market Intelligence",
}: {
  variant?: "lockup" | "mark";
  className?: string;
  /** Pass "" when a parent already labels the logo (e.g. a link's aria-label). */
  title?: string;
}) {
  const a11y = title ? { role: "img" as const, "aria-label": title } : { "aria-hidden": true as const };

  if (variant === "mark") {
    return (
      <svg viewBox="0 0 91 96" className={cn("h-6 w-auto", className)} {...a11y}>
        <path fill={GREEN} d={MARK} />
      </svg>
    );
  }

  // Kit viewBox is 0 0 386 120 with 12px padding; trimmed to the artwork.
  return (
    <svg viewBox="0 5.3 361 103.7" className={cn("h-6 w-auto text-ink", className)} {...a11y}>
      <path fill={GREEN} d={MARK} transform="translate(0 12)" />
      <g fill="currentColor" transform="translate(-12 0)">
        <path d="M133.808 109 135.728 5.32H149.936L168.24 89.416L186.672 5.32H200.752L202.672 109H191.024L189.872 33.736L172.336 109H164.144L146.736 33.736L145.584 109Z" />
        <path d="M223.312 109V5.32H237.52V109Z" />
        <path d="M258.288 109V5.32H268.144L297.584 74.184V5.32H309.616V109H300.4L270.576 38.216V109Z" />
        <path d="M341.264 109V16.072H323.728V5.32H372.752V16.072H355.728V109Z" />
      </g>
    </svg>
  );
}
