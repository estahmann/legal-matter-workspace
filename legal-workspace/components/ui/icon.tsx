const GLYPHS = {
  bin: "M3.5 5.5h13 M8 5.5V3.5h4v2 M5.5 5.5l.75 11h7.5l.75-11 M8.5 9v5M11.5 9v5",
  check: "M5 10.5l3.25 3.25L15 7",
} as const;

export type IconName = keyof typeof GLYPHS;

/** A decorative 20×20 line icon. It is always hidden from screen readers, so
 * the text beside it must say what it means. */
export function Icon({
  name,
  size = 20,
}: {
  readonly name: IconName;
  readonly size?: number;
}) {
  return (
    <svg
      aria-hidden="true"
      width={size}
      height={size}
      viewBox="0 0 20 20"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinecap="round"
      strokeLinejoin="round"
      className="shrink-0"
    >
      <path d={GLYPHS[name]} />
    </svg>
  );
}
