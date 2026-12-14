/**
 * The Legal Workspaces mark: three modules and one orange one, the workspace
 * that is live. On the page the squares use ink (navy in light mode, cream in
 * dark mode). Not brand: in dark mode brand is the dark panel colour, nearly
 * the page's own. On the brand ground (onBrand) they use on-brand, cream in
 * both themes. tests/unit/logo-contrast.test.ts keeps every part at 3:1 or more.
 */
export function Logo({
  size,
  onBrand = false,
}: {
  readonly size: number;
  readonly onBrand?: boolean;
}) {
  const square = onBrand ? "fill-on-brand" : "fill-ink";
  return (
    <svg aria-hidden="true" width={size} height={size} viewBox="0 0 64 64">
      <rect x="4" y="4" width="26" height="26" rx="8" className={square} />
      <circle cx="47" cy="17" r="13" className="fill-brand-orange" />
      <rect x="4" y="34" width="26" height="26" rx="8" className={square} />
      <rect x="34" y="34" width="26" height="26" rx="8" className={square} />
    </svg>
  );
}
