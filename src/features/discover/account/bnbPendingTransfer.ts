import { getAddress, isAddress, isHex, type Address, type Hex } from "viem";
import { activeChain as bnbTestnet, getDeploymentStorageKey } from "./activeDeployment.ts";

type PendingTransferStorage = Pick<
  Storage,
  "getItem" | "removeItem" | "setItem"
>;

export type PendingBnbTransfer = {
  chainId: number;
  direction: "deposit" | "withdraw";
  submittedAt: string;
  transactionHash: Hex;
  walletAddress: Address;
};

type CreatePendingBnbTransferInput = Pick<
  PendingBnbTransfer,
  "direction" | "transactionHash"
> & {
  walletAddress: string;
};

function getPendingTransferKey(walletAddress: string) {
  return getDeploymentStorageKey("transfer", walletAddress);
}

function isTransactionHash(value: unknown): value is Hex {
  return typeof value === "string" && isHex(value) && value.length === 66;
}

function isPendingBnbTransfer(
  value: unknown
): value is PendingBnbTransfer {
  if (!value || typeof value !== "object") return false;
  const transfer = value as Partial<PendingBnbTransfer>;

  return (
    transfer.chainId === bnbTestnet.id
    && (transfer.direction === "deposit" || transfer.direction === "withdraw")
    && typeof transfer.submittedAt === "string"
    && isAddress(transfer.walletAddress ?? "")
    && isTransactionHash(transfer.transactionHash)
  );
}

export function createPendingBnbTransfer(
  input: CreatePendingBnbTransferInput
): PendingBnbTransfer {
  if (
    !isAddress(input.walletAddress)
    || !isTransactionHash(input.transactionHash)
  ) {
    throw new TypeError("Invalid BNB transfer submission");
  }

  return {
    ...input,
    chainId: bnbTestnet.id,
    submittedAt: new Date().toISOString(),
    walletAddress: getAddress(input.walletAddress)
  };
}

export function savePendingBnbTransfer(
  storage: PendingTransferStorage | undefined,
  transfer: PendingBnbTransfer
) {
  try {
    (storage ?? window.localStorage).setItem(
      getPendingTransferKey(transfer.walletAddress),
      JSON.stringify(transfer)
    );
  } catch {
    // Confirmation continues in memory when browser storage is unavailable.
  }
}

export function getPendingBnbTransfer(
  storage: PendingTransferStorage | undefined,
  walletAddress: string
) {
  if (!isAddress(walletAddress)) return undefined;
  const key = getPendingTransferKey(walletAddress);

  try {
    const storedValue = (storage ?? window.localStorage).getItem(key);
    if (!storedValue) return undefined;
    const transfer: unknown = JSON.parse(storedValue);
    if (
      !isPendingBnbTransfer(transfer)
      || transfer.walletAddress.toLowerCase() !== walletAddress.toLowerCase()
    ) {
      try {
        (storage ?? window.localStorage).removeItem(key);
      } catch {
        // Ignore storage cleanup failures.
      }
      return undefined;
    }
    return transfer;
  } catch {
    try {
      (storage ?? window.localStorage).removeItem(key);
    } catch {
      // Ignore storage cleanup failures.
    }
    return undefined;
  }
}

export function clearPendingBnbTransfer(
  storage: PendingTransferStorage | undefined,
  walletAddress: string,
  transactionHash?: Hex
) {
  const transfer = getPendingBnbTransfer(storage, walletAddress);
  if (
    !transfer
    || (
      transactionHash
      && transfer.transactionHash.toLowerCase() !== transactionHash.toLowerCase()
    )
  ) {
    return;
  }

  try {
    (storage ?? window.localStorage).removeItem(getPendingTransferKey(walletAddress));
  } catch {
    // The in-memory pending state is cleared by the caller.
  }
}
