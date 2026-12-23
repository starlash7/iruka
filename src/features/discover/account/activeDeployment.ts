import { getSelectedNetwork, type NetworkId } from "./networkSelection.ts";
import { defineChain } from "viem";
import { getBnbRpcUrl, bnbTestnet } from "../../../bnbChain.ts";

export type DeploymentEnvironment = {
  VITE_IRUKA_DEPLOYMENT?: string;
  VITE_BNB_RPC_URL?: string;
  VITE_MONAD_RPC_URL?: string;
};

function getMonadRpcUrl(value?: string) {
  const fallback = "https://testnet-rpc.monad.xyz";
  if (!value) return fallback;
  try {
    const url = new URL(value);
    return ["https:", "http:"].includes(url.protocol)
      ? url.toString().replace(/\/$/, "") : fallback;
  } catch {
    return fallback;
  }
}

export function getDeployment(env: DeploymentEnvironment = {}, selectedNetwork?: NetworkId) {
  // An environment still naming a retired network must not take the login screen down with it.
  const id = (selectedNetwork ?? env.VITE_IRUKA_DEPLOYMENT) === "monad" ? "monad" : "bnb";
  const rpcUrl = id === "monad"
    ? getMonadRpcUrl(env.VITE_MONAD_RPC_URL)
    : getBnbRpcUrl(env.VITE_BNB_RPC_URL);
  const chain = id === "monad" ? defineChain({
    id: 10143,
    name: "Monad Testnet",
    nativeCurrency: { decimals: 18, name: "Monad", symbol: "MON" },
    rpcUrls: { default: { http: [rpcUrl] } },
    blockExplorers: { default: { name: "MonadVision", url: "https://testnet.monadvision.com" } },
    testnet: true
  }) : defineChain({ ...bnbTestnet, rpcUrls: { default: { http: [rpcUrl] } } });

  return {
    id,
    chain,
    rpcUrl,
    faucetUrl: id === "monad" ? "https://faucet.monad.xyz" : "https://www.bnbchain.org/en/testnet-faucet"
  } as const;
}

const deploymentEnvironment = import.meta.env ?? {};
export const supportedDeployments = [
  getDeployment(deploymentEnvironment, "bnb"),
  getDeployment(deploymentEnvironment, "monad")
];
export const activeDeployment = getDeployment(
  deploymentEnvironment,
  typeof window === "undefined" ? undefined : getSelectedNetwork(window.location.search)
);
export const activeChain = activeDeployment.chain;

export function getDeploymentStorageKey(
  surface: "pull" | "transfer" | "collection",
  walletAddress: string
) {
  const namespace = surface === "collection"
    ? activeDeployment.id === "bnb" ? "collection" : "collection:monad"
    : `${activeDeployment.id}-${surface}`;
  return `iruka:${namespace}:${activeChain.id}:${walletAddress.toLowerCase()}`;
}
