/** Waiting looks the same everywhere. It shows only after a moment (styles.css), so a quick answer does not flicker. */
export function Loading({ children }: { children: string }) {
  return (
    <div className="reader-state ui-loading" role="status">
      <img
        className="reader-loading-mark"
        src="/brand/iruka-logomark.svg"
        alt=""
        width="36"
        height="36"
      />
      {children}
    </div>
  );
}
