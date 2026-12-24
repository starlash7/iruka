/** A letter, not a logo: we do not ship a logo we have no permission for. */
export function AccountAssetMark({ letter }: { letter: string }) {
  return (
    <span aria-hidden="true" className="account-asset-mark">
      {letter}
    </span>
  );
}
