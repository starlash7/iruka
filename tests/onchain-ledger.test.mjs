import {test} from 'node:test';
import assert from 'node:assert/strict';
import {openDatabase} from '../server/db/index.ts';
import {migrateProductDatabase} from '../server/product/migrate.ts';
import {createProduct} from '../server/product/index.ts';
import {TestModelService} from '../server/core/testAdapters.ts';
import {makeDraft} from '../src/features/studio/draft.ts';
import {hashLedgerLeaf,hashSettlementLeaf,merkleProof,merkleRoot,verifyMerkleProof,userTag} from '../src/shared/ledgerProof.ts';
import {keccak256,stringToHex} from 'viem';

const contract='0x00000000000000000000000000000000000000aa';
function fakeChain(){
 const purchases=new Map(),commits=[];
 return {commits,purchases,chainId:91342,contract,explorerUrl:'https://explorer.test',canCommit:true,
  async commitCheckpoint(input){commits.push(input);return keccak256(stringToHex(`commit-${commits.length}`));},
  async readCheckpointReceipt(hash){const index=commits.findIndex((_,i)=>keccak256(stringToHex(`commit-${i+1}`))===hash);return index<0?null:{index,blockNumber:100n+BigInt(index)};},
  async readPurchase(hash){return purchases.get(hash)??null;}};
}

test('merkle proofs verify for every leaf of odd and even trees',()=>{
 for(const size of [1,2,3,5,8,13]){
  const leaves=Array.from({length:size},(_,i)=>keccak256(stringToHex(`leaf-${i}`)));
  const root=merkleRoot(leaves);
  leaves.forEach((leaf,i)=>assert.ok(verifyMerkleProof(leaf,merkleProof(leaves,i),root),`size ${size} index ${i}`));
  assert.equal(verifyMerkleProof(keccak256(stringToHex('other')),merkleProof(leaves,0),root),size===1?false:false);
 }
});

test('GIWA purchases credit pearls once, checkpoints anchor the ledger and owners verify proofs',async()=>{
 const db=await openDatabase();await migrateProductDatabase(db);
 const chain=fakeChain();
 const product=createProduct({db,verifyToken:async token=>({privyDid:`did:privy:${token}`}),model:new TestModelService(['이야기를 이어가요.'],{inputTokens:5,outputTokens:5}),safety:{check:async()=>true},
  models:{test:{maxContextTokens:4000,maxOutputCharacters:4000,reservedCredits:3,actualCredits:()=>3}},testGrant:{amount:10,key:'grant'},
  chain:{client:chain,checkpointIntervalMs:3_600_000,creatorShareBps:5000,settleDelayMs:0}});
 const call=async(path,method='GET',body,token='reader')=>{const response=await product.handler(new Request(`http://local${path}`,{method,headers:{authorization:`Bearer ${token}`,'content-type':'application/json'},body:body===undefined?undefined:JSON.stringify(body)}));return {status:response.status,body:await response.json()};};
 try{
  // Creator publishes; reader chats one turn (3 pearls).
  const draft=makeDraft();draft.title='정산 작품';draft.privateConfig.systemPrompt='SECRET';draft.publicSnapshot.openings=[{id:'first',title:'시작',prologue:'시작',firstMessage:'안녕',suggestedReplies:[]}];
  const saved=(await call('/api/studio/works','POST',draft,'creator')).body.data;
  assert.equal((await call(`/api/studio/works/${saved.work.id}/publish`,'POST',{revision:saved.revision},'creator')).status,201);
  assert.equal((await call('/api/credits/balance')).body.data.available,10);
  const chat=(await call("/api/chats","POST",{workId:saved.work.id,openingId:"first",personaId:null,model:"test"})).body.data.chat;
  const view=(await call(`/api/chats/${chat.id}/view`)).body.data;
  const turn=await product.handler(new Request(`http://local/api/chats/${chat.id}/turns`,{method:'POST',headers:{authorization:'Bearer reader','content-type':'application/json','idempotency-key':'turn-1'},body:JSON.stringify({content:'안녕',parentMessageId:view.chat.activeMessageId,model:'test'})}));
  await turn.text();
  assert.equal((await call('/api/credits/balance')).body.data.available,7);

  // Purchase: server order, on-chain event, idempotent confirm.
  const packages=(await call('/api/credits/packages')).body.data;
  assert.equal(packages.available,true);assert.equal(packages.contract,contract);
  const order=(await call('/api/credits/orders','POST',{packageId:'pearl-100'})).body.data;
  assert.match(order.orderId,/^0x[0-9a-f]{64}$/);assert.equal(order.valueWei,'1000000000000000');
  const txHash=keccak256(stringToHex('purchase-tx'));
  assert.equal((await call(`/api/credits/orders/${order.orderId}/confirm`,'POST',{txHash})).status,409,'unconfirmed tx');
  chain.purchases.set(txHash,{orderId:order.orderId,payer:'0x00000000000000000000000000000000000000b0',value:999n,blockNumber:5n});
  assert.equal((await call(`/api/credits/orders/${order.orderId}/confirm`,'POST',{txHash})).status,409,'underpaid');
  chain.purchases.set(txHash,{orderId:order.orderId,payer:'0x00000000000000000000000000000000000000b0',value:1000000000000000n,blockNumber:5n});
  assert.equal((await call(`/api/credits/orders/${order.orderId}/confirm`,'POST',{txHash},'intruder')).status,404,'other users cannot confirm');
  assert.equal((await call(`/api/credits/orders/${order.orderId}/confirm`,'POST',{txHash})).body.data.status,'paid');
  assert.equal((await call(`/api/credits/orders/${order.orderId}/confirm`,'POST',{txHash})).body.data.status,'paid','replay is idempotent');
  assert.equal((await call('/api/credits/balance')).body.data.available,107);
  const other=(await call('/api/credits/orders','POST',{packageId:'pearl-100'})).body.data;
  chain.purchases.set(keccak256(stringToHex('x')),{orderId:order.orderId,payer:'0x00000000000000000000000000000000000000b0',value:1000000000000000n,blockNumber:6n});
  assert.equal((await call(`/api/credits/orders/${other.orderId}/confirm`,'POST',{txHash:keccak256(stringToHex('x'))})).status,409,'event must name this order');

  // Keeper seals and anchors; nothing personal goes into the commit.
  await product.maintain();await product.maintain();
  assert.equal(chain.commits.length,1);
  assert.doesNotMatch(JSON.stringify(chain.commits,(_,v)=>typeof v==='bigint'?v.toString():v),/reader|creator|did:privy|안녕/);
  const history=(await call('/api/credits/history')).body.data.entries;
  assert.ok(history.length>=3);assert.ok(history.every(entry=>entry.verification==='anchored'));
  const root=chain.commits[0].root;
  for(const entry of history){
   const proofs=(await call(`/api/credits/proofs?entry=${entry.id}`)).body.data.items;
   assert.ok(proofs.length>=1);
   for(const item of proofs){
    assert.equal(hashLedgerLeaf(item.leaf),item.leafHash);
    assert.equal(item.checkpoint.root,root);
    assert.ok(verifyMerkleProof(item.leafHash,item.proof,item.checkpoint.root));
   }
  }
  assert.equal((await call(`/api/credits/proofs?entry=${history[0].id}`,'GET',undefined,'intruder')).body.data.items.length,0,'proofs are owner-only');

  // Creator settlement: 3 pearls spent on the work, 50% share, provable against the same root.
  const settlements=(await call('/api/credits/settlements','GET',undefined,'creator')).body.data;
  assert.equal(settlements.totalSpent,3);assert.equal(settlements.totalShare,1);
  const item=settlements.items[0];assert.equal(item.status,'anchored');assert.equal(item.title,'정산 작품');
  assert.equal(hashSettlementLeaf(item.proof.leaf),item.proof.leafHash);
  assert.ok(verifyMerkleProof(item.proof.leafHash,item.proof.proof,root));
  assert.equal(item.proof.leaf.creatorTag,userTag((await db.query("SELECT id FROM users WHERE privy_did='did:privy:creator'")).rows[0].id));

  // Next range continues exactly where the last ended.
  const next=createProduct({db,verifyToken:async token=>({privyDid:`did:privy:${token}`}),testGrant:{amount:5,key:'grant-2'},chain:{client:chain,checkpointIntervalMs:0,creatorShareBps:5000,settleDelayMs:0}});
  await next.handler(new Request('http://local/api/credits/balance',{headers:{authorization:'Bearer newcomer'}}));
  await next.maintain();
  assert.equal(chain.commits.length,2);assert.equal(chain.commits[1].fromSeq,chain.commits[0].toSeq);
 }finally{await db.close();}
});
