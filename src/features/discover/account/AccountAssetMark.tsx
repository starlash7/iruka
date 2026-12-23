export type AccountAssetMarkKind =
  | "ethereum"
  | "bnb"
  | "upbit"
  | "usdc"
  | "usdt";

/** BNB has no picture here: we do not ship a logo we have no permission for. */
const markSources: Record<Exclude<AccountAssetMarkKind, "bnb">, string> = {
  ethereum: "/assets/wallet-ethereum.png",
  upbit: "/assets/wallet-upbit.png",
  usdc: "/assets/wallet-usdc.png",
  usdt: "/assets/wallet-usdt.png"
};

export function AccountAssetMark({
  kind
}: {
  kind: AccountAssetMarkKind;
}) {
  return (
    <span
      aria-hidden="true"
      className={`account-asset-mark account-asset-mark-${kind}`}
    >
      {kind === "bnb" ? "B" : <img
        alt=""
        className="account-asset-logo"
        src={markSources[kind]}
      />}
    </span>
  );
}
