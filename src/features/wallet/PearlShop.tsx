import { locale, t } from '../../shared/language';
import { useState } from 'react';
import { usePrivy, useWallets } from '@privy-io/react-auth';
import { ExternalLink, Wallet } from '../../ui/icons';
import type { Hex } from 'viem';
import { Button } from '../../ui';
import { PearlIcon } from '../../ui/PearlIcon';
import { ApiClientError } from '../../shared/apiClient';
import {
  formatCoin,
  getTestUsdt,
  payOrder,
  pickWallet,
  walletError,
  type OrderDto,
  type PackagesDto,
  type PayAsset,
} from './chainLedger';

type Request = <T>(path: string, init?: RequestInit) => Promise<{ data: T }>;
type Step =
  | { state: 'idle' }
  | { state: 'filled' }
  | { state: 'busy'; label: string; packageId: string }
  | { state: 'done'; pearls: number; url: string }
  | { state: 'error'; message: string };
const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/** The test network gives BNB away on this page only. */
const bnbFaucet = 'https://www.bnbchain.org/en/testnet-faucet';
/** Buys pearls with BNB or USDT: the server issues an order, the wallet pays the contract, the server credits after reading the event. */
export function PearlShop({
  shop,
  request,
  onPaid,
}: {
  shop: PackagesDto;
  request: Request;
  onPaid: () => void;
}) {
  const { linkWallet } = usePrivy();
  const { wallets } = useWallets();
  const wallet = pickWallet(wallets);
  const [asset, setAsset] = useState<PayAsset>('BNB');
  const [step, setStep] = useState<Step>({ state: 'idle' });
  async function buy(packageId: string) {
    if (!wallet || step.state === 'busy') return;
    try {
      setStep({ state: 'busy', label: t('주문 만드는 중…'), packageId });
      const order = (
        await request<OrderDto>('/api/credits/orders', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ packageId, asset }),
        })
      ).data;
      const txHash = await payOrder(wallet, order, (label) =>
        setStep({ state: 'busy', label, packageId }),
      );
      const confirmed = await confirm(order.orderId, txHash);
      setStep({ state: 'done', pearls: confirmed.pearls, url: `${shop.explorerUrl}/tx/${txHash}` });
      onPaid();
    } catch (error) {
      setStep({
        state: 'error',
        message:
          error instanceof ApiClientError
            ? error.message
            : walletError(error, t('결제를 완료하지 못했어요. 지갑 잔액을 확인해 주세요.')),
      });
    }
  }
  async function fillUsdt() {
    if (!wallet || !shop.contract || !shop.chainId || step.state === 'busy') return;
    try {
      setStep({
        state: 'busy',
        label: t('지갑에서 테스트 USDT 받기를 승인해 주세요'),
        packageId: '',
      });
      await getTestUsdt(wallet, shop.contract, shop.chainId);
      setStep({ state: 'filled' });
    } catch (error) {
      setStep({
        state: 'error',
        message: walletError(
          error,
          t('테스트 USDT를 받지 못했어요. 수수료로 쓸 테스트 BNB가 있는지 확인해 주세요.'),
        ),
      });
    }
  }
  async function confirm(orderId: Hex, txHash: Hex) {
    for (let attempt = 0; ; attempt++) {
      try {
        return (
          await request<OrderDto>(`/api/credits/orders/${orderId}/confirm`, {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({ txHash }),
          })
        ).data;
      } catch (error) {
        if (!(error instanceof ApiClientError && error.status === 409 && attempt < 10)) throw error;
        await wait(3000);
      }
    }
  }
  return (
    <section className="pearl-shop" aria-labelledby="pearl-shop-title">
      <div className="pearl-shop-head">
        <h2 id="pearl-shop-title">{t('펄 충전')}</h2>
        <span>{t('테스트용 코인으로 결제해요 · 기록은 공개 장부에 남아요')}</span>
      </div>
      {!wallet ? (
        <div className="pearl-shop-wallet">
          <p>{t('충전하려면 지갑을 연결해 주세요.')}</p>
          <Button variant="secondary" onClick={() => linkWallet()}>
            <Wallet size={16} />
            {t('지갑 연결')}
          </Button>
        </div>
      ) : (
        <>
          <div className="pearl-assets" role="group" aria-label={t('결제 코인')}>
            <span className="reader-chips">
              {(['BNB', 'USDT'] as const).map((item) => (
                <button
                  key={item}
                  type="button"
                  aria-pressed={asset === item}
                  disabled={step.state === 'busy'}
                  onClick={() => setAsset(item)}
                >
                  {item}
                </button>
              ))}
            </span>
            {asset === 'BNB' ? (
              <a href={bnbFaucet} target="_blank" rel="noreferrer">
                {t('테스트 BNB 받기')}
                <ExternalLink size={12} />
              </a>
            ) : (
              <button
                type="button"
                className="pearl-assets-fill"
                disabled={step.state === 'busy'}
                onClick={() => void fillUsdt()}
              >
                {t('테스트 USDT 받기')}
              </button>
            )}
          </div>
          <ul className="pearl-packages">
            {shop.packages.map((item) => (
              <li key={item.id}>
                <span className="pearl-package-amount">
                  <PearlIcon size={18} />
                  {item.pearls.toLocaleString(locale())}
                </span>
                <span className="pearl-package-price">
                  {formatCoin(item.prices[asset])} {asset}
                </span>
                <Button disabled={step.state === 'busy'} onClick={() => void buy(item.id)}>
                  {step.state === 'busy' && step.packageId === item.id ? t('진행 중…') : t('충전')}
                </Button>
              </li>
            ))}
          </ul>
        </>
      )}
      {step.state === 'busy' && (
        <p role="status" className="pearl-shop-status">
          {step.label}
        </p>
      )}
      {step.state === 'filled' && (
        <p role="status" className="pearl-shop-status pearl-shop-status--done">
          {t('테스트 USDT 100개를 받았어요.')}
        </p>
      )}
      {step.state === 'done' && (
        <p role="status" className="pearl-shop-status pearl-shop-status--done">
          {t('펄 {value}개를 충전했어요.', { value: step.pearls.toLocaleString(locale()) })}{' '}
          <a href={step.url} target="_blank" rel="noreferrer">
            {t('거래 보기')}
            <ExternalLink size={12} />
          </a>
        </p>
      )}
      {step.state === 'error' && (
        <p role="alert" className="pearl-shop-status pearl-shop-status--error">
          {step.message}
        </p>
      )}
      {wallet && (
        <p className="pearl-shop-wallet-address">
          {t('결제 지갑 {value}…{value2}', {
            value: wallet.address.slice(0, 6),
            value2: wallet.address.slice(-4),
          })}
        </p>
      )}
    </section>
  );
}
