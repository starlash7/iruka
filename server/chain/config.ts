import {isAddress,getAddress,type Hex} from 'viem';
export interface PearlPackage {id:string;pearls:number;priceWei:bigint;label:string}
/** Test-network prices. Server-owned: the browser only names a package id. */
export const pearlPackages:readonly PearlPackage[]=[
 {id:'pearl-100',pearls:100,priceWei:1_000_000_000_000_000n,label:'0.001 ETH'},
 {id:'pearl-550',pearls:550,priceWei:5_000_000_000_000_000n,label:'0.005 ETH'},
 {id:'pearl-1200',pearls:1200,priceWei:10_000_000_000_000_000n,label:'0.01 ETH'},
];
export interface ChainConfig {
 chainId:number;rpcUrl:string;contract:Hex;explorerUrl:string;
 /** Keeper key signs checkpoints. Without it purchases still verify; anchoring is off. */
 keeperKey?:Hex;checkpointIntervalMs:number;creatorShareBps:number;confirmations:number;
}
/** Reads GIWA settings. Returns undefined (chain features off) until the contract address is set. Errors name settings, never values. */
export function readChainConfig(env:NodeJS.ProcessEnv):ChainConfig|undefined{
 const contract=env.IRUKA_LEDGER_ADDRESS?.trim();
 if(!contract)return undefined;
 if(!isAddress(contract))throw new Error('IRUKA_LEDGER_ADDRESS must be an address');
 const keeperKey=env.CHAIN_KEEPER_KEY?.trim();
 if(keeperKey&&!/^0x[0-9a-fA-F]{64}$/.test(keeperKey))throw new Error('CHAIN_KEEPER_KEY must be a 32-byte hex key');
 const number=(name:string,fallback:number,min:number,max:number)=>{const value=Number(env[name]??fallback);if(!Number.isInteger(value)||value<min||value>max)throw new Error(`${name} must be ${min}-${max}`);return value;};
 return {chainId:number('GIWA_CHAIN_ID',91342,1,2**31-1),rpcUrl:env.GIWA_RPC_URL?.trim()||'https://sepolia-rpc.giwa.io',contract:getAddress(contract),
  explorerUrl:(env.GIWA_EXPLORER_URL?.trim()||'https://sepolia-explorer.giwa.io').replace(/\/$/,''),
  ...(keeperKey?{keeperKey:keeperKey as Hex}:{}),checkpointIntervalMs:number('CHECKPOINT_INTERVAL_MS',3_600_000,10_000,86_400_000),
  creatorShareBps:number('CREATOR_SHARE_BPS',5000,0,10000),confirmations:number('CHAIN_CONFIRMATIONS',1,0,64)};
}
