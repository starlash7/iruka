import {createPublicClient,createWalletClient,decodeEventLog,defineChain,http,type Hex} from 'viem';
import {privateKeyToAccount} from 'viem/accounts';
import {irukaLedgerAbi} from '../../src/shared/irukaLedgerAbi.ts';
import type {ChainConfig} from './config.ts';

export interface PurchaseEvent {orderId:Hex;payer:string;value:bigint;blockNumber:bigint}
/** The only chain operations the server needs. Tests replace it with an in-memory fake. */
export interface LedgerChain {
 chainId:number;contract:Hex;explorerUrl:string;canCommit:boolean;
 commitCheckpoint(input:{fromSeq:bigint;toSeq:bigint;root:Hex;leafCount:number}):Promise<Hex>;
 /** Null while the transaction is not yet mined/confirmed. Throws when it reverted. */
 readCheckpointReceipt(txHash:Hex):Promise<{index:number;blockNumber:bigint}|null>;
 readPurchase(txHash:Hex):Promise<PurchaseEvent|null>;
}
export function createLedgerChain(config:ChainConfig):LedgerChain{
 const chain=defineChain({id:config.chainId,name:'GIWA',nativeCurrency:{name:'Ether',symbol:'ETH',decimals:18},rpcUrls:{default:{http:[config.rpcUrl]}}});
 const client=createPublicClient({chain,transport:http(config.rpcUrl)});
 const wallet=config.keeperKey?createWalletClient({chain,transport:http(config.rpcUrl),account:privateKeyToAccount(config.keeperKey)}):undefined;
 async function confirmedReceipt(hash:Hex){
  const receipt=await client.getTransactionReceipt({hash}).catch(()=>null);
  if(!receipt)return null;
  if(receipt.status!=='success')throw new Error('transaction reverted');
  if(receipt.to?.toLowerCase()!==config.contract.toLowerCase())throw new Error('transaction targets another contract');
  if(config.confirmations>0&&(await client.getBlockNumber({cacheTime:0}))-receipt.blockNumber+1n<BigInt(config.confirmations))return null;
  return receipt;
 }
 function events(receipt:NonNullable<Awaited<ReturnType<typeof confirmedReceipt>>>){
  return receipt.logs.filter(log=>log.address.toLowerCase()===config.contract.toLowerCase()).flatMap(log=>{
   try{return [decodeEventLog({abi:irukaLedgerAbi,data:log.data,topics:log.topics})];}catch{return [];}
  });
 }
 return {chainId:config.chainId,contract:config.contract,explorerUrl:config.explorerUrl,canCommit:!!wallet,
  async commitCheckpoint({fromSeq,toSeq,root,leafCount}){
   if(!wallet)throw new Error('keeper key is not configured');
   return wallet.writeContract({address:config.contract,abi:irukaLedgerAbi,functionName:'commitCheckpoint',args:[fromSeq,toSeq,root,leafCount]});
  },
  async readCheckpointReceipt(txHash){
   const receipt=await confirmedReceipt(txHash);if(!receipt)return null;
   const event=events(receipt).find(item=>item.eventName==='CheckpointCommitted');
   if(!event)throw new Error('checkpoint event missing');
   return {index:Number((event.args as {index:bigint}).index),blockNumber:receipt.blockNumber};
  },
  async readPurchase(txHash){
   const receipt=await confirmedReceipt(txHash);if(!receipt)return null;
   const event=events(receipt).find(item=>item.eventName==='PearlPurchased');
   if(!event)throw new Error('purchase event missing');
   const args=event.args as {orderId:Hex;payer:string;value:bigint};
   return {orderId:args.orderId,payer:args.payer,value:args.value,blockNumber:receipt.blockNumber};
  }};
}
