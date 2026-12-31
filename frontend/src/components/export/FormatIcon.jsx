/* featureos:export-anywhere@1.0.1 */
/** A file with a folded corner. It turns to the accent colour when its card (class "group") holds the checked radio. */
export default function FormatIcon({ format, locked }) {
  return (
    <svg className="h-9 w-[30px] shrink-0" viewBox="0 0 40 48" aria-hidden="true">
      <title>{format.label}</title>
      <path className={locked ? 'fill-line' : 'fill-muted group-has-checked:fill-primary'} d="M4 4a3 3 0 0 1 3-3h16l13 13v30a3 3 0 0 1-3 3H7a3 3 0 0 1-3-3z" />
      <path className={locked ? 'fill-field' : 'fill-field group-has-checked:fill-primary-hover'} d="M23 1l13 13H26a3 3 0 0 1-3-3z" />
      <text className={locked ? 'fill-muted' : 'fill-surface group-has-checked:fill-on-primary'} x="20" y="34" textAnchor="middle" fontSize="9.5" fontWeight="700" letterSpacing=".02em">{format.tag}</text>
    </svg>
  );
}
