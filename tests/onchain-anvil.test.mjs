import {test} from 'node:test';
import assert from 'node:assert/strict';
import {spawn,spawnSync} from 'node:child_process';
import {createPublicClient,createWalletClient,defineChain,encodeFunctionData,http,keccak256,stringToHex} from 'viem';
import {privateKeyToAccount} from 'viem/accounts';
import {irukaLedgerAbi} from '../src/shared/irukaLedgerAbi.ts';
import {irukaLedgerBytecode} from '../scripts/chain/irukaLedgerBytecode.ts';
import {createLedgerChain} from '../server/chain/client.ts';

const hasAnvil=spawnSync('anvil',['--version']).status===0;
// Anvil's well-known development keys (public test fixtures, never real funds).
const deployerKey='0xac0974bec39a17e36ba4a6b4d238ff944bacb478cbed5efcae784d7bf4f2ff80';
const buyerKey='0x59c6995e998f97a5a0044966f0945389dc9e86dae88c7a8412f4603b6b78690d';
test('IrukaLedger on a local chain: purchase event and checkpoint receipt read through the server client',{skip:!hasAnvil&&'anvil not installed'},async()=>{
 const port=8545+Math.floor(Math.random()*500),rpcUrl=`http://127.0.0.1:${port}`;
 const node=spawn('anvil',['--port',String(port),'--chain-id','91342','--silent']);
 try{
  const chain=defineChain({id:91342,name:'anvil',nativeCurrency:{name:'Ether',symbol:'ETH',decimals:18},rpcUrls:{default:{http:[rpcUrl]}}});
  const client=createPublicClient({chain,transport:http(rpcUrl)});
  for(let i=0;i<50;i++){try{await client.getBlockNumber();break;}catch{await new Promise(r=>setTimeout(r,100));}}
  const deployer=privateKeyToAccount(deployerKey),buyer=privateKeyToAccount(buyerKey);
  const deployWallet=createWalletClient({chain,account:deployer,transport:http(rpcUrl)});
  const deployHash=await deployWallet.deployContract({abi:irukaLedgerAbi,bytecode:irukaLedgerBytecode,args:[deployer.address,deployer.address]});
  const contract=(await client.waitForTransactionReceipt({hash:deployHash})).contractAddress;
  const ledger=createLedgerChain({chainId:91342,rpcUrl,contract,explorerUrl:'http://explorer',keeperKey:deployerKey,checkpointIntervalMs:60000,creatorShareBps:5000,confirmations:1});
  const orderId=keccak256(stringToHex('order'));
  const buyerWallet=createWalletClient({chain,account:buyer,transport:http(rpcUrl)});
  const payHash=await buyerWallet.sendTransaction({to:contract,value:10n**15n,data:encodeFunctionData({abi:irukaLedgerAbi,functionName:'purchase',args:[orderId]})});
  await client.waitForTransactionReceipt({hash:payHash});
  const purchase=await ledger.readPurchase(payHash);
  assert.equal(purchase.orderId,orderId);assert.equal(purchase.value,10n**15n);assert.equal(purchase.payer.toLowerCase(),buyer.address.toLowerCase());
  const plain=await buyerWallet.sendTransaction({to:buyer.address,value:1n});await client.waitForTransactionReceipt({hash:plain});
  await assert.rejects(ledger.readPurchase(plain),/another contract/);
  const commitHash=await ledger.commitCheckpoint({fromSeq:0n,toSeq:5n,root:keccak256(stringToHex('root')),leafCount:5});
  await client.waitForTransactionReceipt({hash:commitHash});
  assert.deepEqual(await ledger.readCheckpointReceipt(commitHash),{index:0,blockNumber:(await client.getTransactionReceipt({hash:commitHash})).blockNumber});
  const stored=await client.readContract({address:contract,abi:irukaLedgerAbi,functionName:'checkpoint',args:[0n]});
  assert.equal(stored.root,keccak256(stringToHex('root')));
 }finally{node.kill();}
});
