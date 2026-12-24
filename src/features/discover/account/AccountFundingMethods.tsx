import { ArrowDownToLine, ChevronRight } from 'lucide-react';
import type { AccountCopy } from './AccountPage';
import { AccountAssetMark } from './AccountAssetMark';

export function AccountFundingMethods({
  copy,
  onSelectCrypto,
}: {
  copy: AccountCopy;
  onSelectCrypto: () => void;
}) {
  return (
    <div className="account-funding-methods">
      <button
        className="account-funding-method"
        data-autofocus
        onClick={onSelectCrypto}
        type="button"
      >
        <span className="account-funding-method-icon">
          <ArrowDownToLine size={19} />
        </span>
        <span className="account-funding-method-copy">
          <strong>{copy.transferCrypto}</strong>
          <small>
            {copy.bnbTestnet} · {copy.nativeSymbol}
          </small>
        </span>
        <span className="account-funding-method-marks">
          <AccountAssetMark letter="B" />
          <ChevronRight size={18} />
        </span>
      </button>
    </div>
  );
}
