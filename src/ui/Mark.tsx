/** The sign of the site: a track that turns back on itself. */
export function Mark({ size = 22 }: { size?: number }) {
  return (
    <svg className="mark" width={size} height={size} viewBox="0 0 24 24" aria-hidden="true" focusable="false">
      <path d="M2 18.5h9.5a4 4 0 0 0 0-8H8a3.5 3.5 0 0 1 0-7h14" fill="none" stroke="currentColor" strokeWidth="3.6" />
      <rect className="mark-start" x="17.5" y="15.5" width="6" height="6" />
    </svg>
  );
}
