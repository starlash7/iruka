import { activeDeployment } from "./activeDeployment.ts";
import { Check, ChevronDown } from "lucide-react";
import type { AccountCopy } from "./AccountPage";
import {
  AccountAssetMark,
  type AccountAssetMarkKind
} from "./AccountAssetMark";

type AccountAssetFieldProps = {
  copy: AccountCopy;
  label: string;
  type: "chain" | "token";
};

type AccountAssetOption = {
  available: boolean;
  id: string;
  kind: AccountAssetMarkKind;
  label: string;
};

export function AccountAssetField({
  copy,
  label,
  type
}: AccountAssetFieldProps) {
  const options: AccountAssetOption[] = type === "token"
    ? [
        { available: true, id: "native", kind: activeDeployment.id === "monad" ? "monad-token" : "bnb", label: copy.nativeSymbol },
        { available: false, id: "usdc", kind: "usdc", label: "USDC" },
        { available: false, id: "usdt", kind: "usdt", label: "USDT" }
      ]
    : [
        {
          available: true,
          id: activeDeployment.id,
          kind: activeDeployment.id === "monad" ? "monad" : "bnb",
          label: copy.bnbTestnet
        },
        {
          available: false,
          id: "ethereum",
          kind: "ethereum",
          label: copy.ethereum
        }
      ];
  const selected = options[0];

  return (
    <div className="account-asset-field">
      <span>{label}</span>
      <details className="account-asset-menu" data-funds-menu={type} name="account-assets">
        <summary aria-label={label}>
          <AccountAssetMark kind={selected.kind} />
          <strong>{selected.label}</strong>
          <ChevronDown aria-hidden="true" size={16} />
        </summary>
        <div
          aria-label={`${label} options`}
          className="account-asset-options"
          role="listbox"
        >
          {options.map((option) => (
            <div
              aria-disabled={!option.available}
              aria-selected={option.available}
              className={`account-asset-option${
                option.available ? " account-asset-option-active" : ""
              }`}
              key={option.id}
              role="option"
            >
              <AccountAssetMark kind={option.kind} />
              <span>
                <strong>{option.label}</strong>
                {!option.available ? <small>{copy.comingSoon}</small> : null}
              </span>
              {option.available ? (
                <Check aria-hidden="true" size={16} />
              ) : null}
            </div>
          ))}
        </div>
      </details>
    </div>
  );
}
