import {createPublicClient,encodeFunctionData,http,toHex,type Hex} from 'viem';
import {giwaSepolia} from '../../giwaChain';
import {irukaLedgerAbi} from '../../shared/irukaLedgerAbi';
import {hashLedgerLeaf,hashSettlementLeaf,verifyMerkleProof,type LedgerLeaf,type SettlementLeaf} from '../../shared/ledgerProof';
import type {GiwaWallet} from '../discover/account/walletTypes';

export interface PearlPackageDto {id:string;pearls:number;valueWei:string;label:string}
export interface PackagesDto {available:boolean;chainId?:number;contract?:Hex;explorerUrl?:string;packages:PearlPackageDto[]}
export interface OrderDto {orderId:Hex;contract:Hex;chainId:number;valueWei:string;pearls:number;status:'pending'|'paid';txHash:Hex|null}
export interface CheckpointProof {index:number;fromSeq:string;toSeq:string;root:Hex;txHash:Hex;blockNumber:string;explorerUrl:string}
export interface EntryProof {leaf:LedgerLeaf;leafHash:Hex;proof:Hex[];checkpoint:CheckpointProof}
export interface SettlementProof {leaf:SettlementLeaf;leafHash:Hex;proof:Hex[];checkpoint:CheckpointProof}

const client=createPublicClient({chain:giwaSepolia,transport:http(giwaSepolia.rpcUrls.default.http[0])});

/** Sends the purchase transaction from the user's wallet and waits for it to be mined. */
export async function payOrder(wallet:GiwaWallet,order:OrderDto,onSubmitted?:(hash:Hex)=>void):Promise<Hex>{
 await wallet.switchChain(order.chainId);
 const provider=await wallet.getEthereumProvider();
 const hash=await provider.request({method:'eth_sendTransaction',params:[{from:wallet.address,to:order.contract,value:toHex(BigInt(order.valueWei)),
  data:encodeFunctionData({abi:irukaLedgerAbi,functionName:'purchase',args:[order.orderId]})}]} as never);
 if(typeof hash!=='string'||!hash.startsWith('0x'))throw new Error('지갑이 거래를 보내지 않았어요.');
 onSubmitted?.(hash as Hex);
 const receipt=await client.waitForTransactionReceipt({hash:hash as Hex});
 if(receipt.status!=='success')throw new Error('거래가 실패했어요.');
 return hash as Hex;
}

/** Verifies in the browser: the leaf hashes to what the server says, the proof reaches the root, and GIWA stores that root. */
export async function verifyOnChain(contract:Hex,item:{leafHash:Hex;proof:Hex[];checkpoint:CheckpointProof},leafHash:Hex):Promise<boolean>{
 if(leafHash.toLowerCase()!==item.leafHash.toLowerCase()||!verifyMerkleProof(leafHash,item.proof,item.checkpoint.root))return false;
 const stored=await client.readContract({address:contract,abi:irukaLedgerAbi,functionName:'checkpoint',args:[BigInt(item.checkpoint.index)]});
 return stored.root.toLowerCase()===item.checkpoint.root.toLowerCase()&&stored.toSeq.toString()===item.checkpoint.toSeq;
}
export const verifyEntry=(contract:Hex,item:EntryProof)=>verifyOnChain(contract,item,hashLedgerLeaf(item.leaf));
export const verifySettlement=(contract:Hex,item:SettlementProof)=>verifyOnChain(contract,item,hashSettlementLeaf(item.leaf));
