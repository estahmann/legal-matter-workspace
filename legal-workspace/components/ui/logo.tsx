/**
 * The Legal Workspaces mark: three navy modules and one orange one, the
 * workspace that is live. On the navy brand ground the squares turn cream.
 */
export function Logo({
  size,
  onBrand = false,
}: {
  readonly size: number;
  readonly onBrand?: boolean;
}) {
  const square = onBrand ? "fill-on-brand" : "fill-brand";
  return (
    <svg aria-hidden="true" width={size} height={size} viewBox="0 0 64 64">
      <rect x="4" y="4" width="26" height="26" rx="8" className={square} />
      <circle cx="47" cy="17" r="13" className="fill-brand-orange" />
      <rect x="4" y="34" width="26" height="26" rx="8" className={square} />
      <rect x="34" y="34" width="26" height="26" rx="8" className={square} />
    </svg>
  );
}
