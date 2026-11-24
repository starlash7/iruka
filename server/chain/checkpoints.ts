import type {Hex} from 'viem';
import type {Database} from '../db/index.ts';
import {hashLedgerLeaf,hashSettlementLeaf,merkleProof,merkleRoot,turnTag,userTag,workTag,type LedgerLeaf,type SettlementLeaf} from '../../src/shared/ledgerProof.ts';
import type {LedgerChain} from './client.ts';
import {notify} from '../community/notify.ts';

type EntryRow={id:string;seq:string;user_id:string;kind:string;amount:string;turn_request_id:string|null;created:string};
type SettlementRow={work_id:string;creator_id:string;spent:string;share:string};
export interface CheckpointRow {id:string;from_seq:string;to_seq:string;root:Hex;leaf_count:number;status:'pending'|'submitted'|'anchored';
 chain_index:number|null;tx_hash:Hex|null;block_number:string|null;created_at:string}
const maxLeaves=2000;

const toLedgerLeaf=(row:EntryRow):LedgerLeaf=>({seq:row.seq,entryId:row.id,userTag:userTag(row.user_id),kind:row.kind,amount:row.amount,turnTag:turnTag(row.turn_request_id),createdAt:Number(row.created)});
const toSettlementLeaf=(from:string,to:string,row:SettlementRow):SettlementLeaf=>({fromSeq:from,toSeq:to,workTag:workTag(row.work_id),creatorTag:userTag(row.creator_id),spent:row.spent,share:row.share});
async function entryRows(db:Database,from:string,to:string){
 return (await db.query<EntryRow>(`SELECT id::text,seq::text,user_id::text,kind,amount::text,turn_request_id::text,extract(epoch FROM created_at)::bigint::text AS created
  FROM credit_ledger WHERE seq>$1::bigint AND seq<=$2::bigint ORDER BY seq`,[from,to])).rows;
}
/** Leaves in a fixed order: ledger rows by seq, then settlements by work id. Rows are append-only, so this is reproducible. */
async function checkpointLeaves(db:Database,checkpoint:{id:string;from_seq:string;to_seq:string}){
 const entries=await entryRows(db,checkpoint.from_seq,checkpoint.to_seq);
 const settlements=(await db.query<SettlementRow>('SELECT work_id::text,creator_id::text,spent::text,share::text FROM creator_settlements WHERE checkpoint_id=$1 ORDER BY work_id',[checkpoint.id])).rows;
 const ledger=entries.map(toLedgerLeaf),settled=settlements.map(row=>toSettlementLeaf(checkpoint.from_seq,checkpoint.to_seq,row));
 return {entries,ledger,settlements,settled,hashes:[...ledger.map(hashLedgerLeaf),...settled.map(hashSettlementLeaf)]};
}

export interface ChainKeeper {run():Promise<void>}
/** Hourly: seal settled ledger rows into one checkpoint, then anchor its Merkle root on GIWA. */
/** settleDelayMs keeps just-committed rows out so a slower transaction cannot land below a sealed range. */
export function createChainKeeper({db,chain,intervalMs,creatorShareBps,settleDelayMs=60_000,now=()=>Date.now()}:{db:Database;chain:LedgerChain;intervalMs:number;creatorShareBps:number;settleDelayMs?:number;now?:()=>number}):ChainKeeper{
 let running=false;
 async function createCheckpoint(){
  return db.transaction(async tx=>{
   await tx.query('SELECT pg_advisory_xact_lock(20261124)');
   const open=await tx.query("SELECT id FROM ledger_checkpoints WHERE status<>'anchored' LIMIT 1");
   if(open.rows.length)return;
   const last=(await tx.query<{to_seq:string|null;created_at:string|null}>('SELECT max(to_seq)::text AS to_seq,max(created_at)::text AS created_at FROM ledger_checkpoints')).rows[0];
   if(last.created_at&&now()-new Date(last.created_at).getTime()<intervalMs)return;
   const from=last.to_seq??'0';
   const range=(await tx.query<{to_seq:string|null}>(`SELECT max(seq)::text AS to_seq FROM (SELECT seq FROM credit_ledger
    WHERE seq>$1::bigint AND created_at<=now()-($2::bigint*interval '1 millisecond') ORDER BY seq LIMIT ${maxLeaves}) s`,[from,settleDelayMs])).rows[0];
   if(!range.to_seq)return;
   const to=range.to_seq;
   // Creator share per work from turns charged in this range; each turn's net use includes its refund rows.
   const settlements=(await tx.query<SettlementRow>(`SELECT w.id::text AS work_id,w.owner_id::text AS creator_id,sum(-t.net)::text AS spent,
     floor(sum(-t.net)*$3::bigint/10000)::bigint::text AS share
    FROM (SELECT c.turn_request_id,(SELECT sum(x.amount) FROM credit_ledger x WHERE x.turn_request_id=c.turn_request_id) AS net
     FROM credit_ledger c WHERE c.kind='charge' AND c.seq>$1::bigint AND c.seq<=$2::bigint) t
    JOIN turn_requests r ON r.id=t.turn_request_id JOIN chats ch ON ch.id=r.chat_id JOIN works w ON w.id=ch.work_id
    WHERE t.net<0 GROUP BY w.id,w.owner_id ORDER BY w.id`,[from,to,creatorShareBps])).rows;
   const leaves=[...(await entryRows(tx,from,to)).map(row=>hashLedgerLeaf(toLedgerLeaf(row))),...settlements.map(row=>hashSettlementLeaf(toSettlementLeaf(from,to,row)))];
   const {rows}=await tx.query<{id:string}>(`INSERT INTO ledger_checkpoints(from_seq,to_seq,root,leaf_count,chain_id,contract)
    VALUES($1,$2,$3,$4,$5,$6) RETURNING id::text`,[from,to,merkleRoot(leaves).toLowerCase(),leaves.length,chain.chainId,chain.contract]);
   for(const row of settlements)await tx.query('INSERT INTO creator_settlements(checkpoint_id,work_id,creator_id,spent,share) VALUES($1,$2,$3,$4,$5)',[rows[0].id,row.work_id,row.creator_id,row.spent,row.share]);
  });
 }
 async function advance(){
  const {rows}=await db.query<CheckpointRow>("SELECT id::text,from_seq::text,to_seq::text,root,leaf_count,status,tx_hash FROM ledger_checkpoints WHERE status<>'anchored' ORDER BY id LIMIT 1");
  const checkpoint=rows[0];if(!checkpoint)return;
  if(!checkpoint.tx_hash){
   try{
    const txHash=await chain.commitCheckpoint({fromSeq:BigInt(checkpoint.from_seq),toSeq:BigInt(checkpoint.to_seq),root:checkpoint.root,leafCount:checkpoint.leaf_count});
    await db.query("UPDATE ledger_checkpoints SET status='submitted',tx_hash=$2,error=NULL WHERE id=$1 AND tx_hash IS NULL",[checkpoint.id,txHash.toLowerCase()]);
   }catch(error){await db.query('UPDATE ledger_checkpoints SET error=$2 WHERE id=$1',[checkpoint.id,String((error as Error).message??error).slice(0,300)]);}
   return;
  }
  try{
   const receipt=await chain.readCheckpointReceipt(checkpoint.tx_hash);if(!receipt)return;
   await db.transaction(async tx=>{
    await tx.query("UPDATE ledger_checkpoints SET status='anchored',chain_index=$2,block_number=$3,anchored_at=now(),error=NULL WHERE id=$1",[checkpoint.id,receipt.index,receipt.blockNumber.toString()]);
    const settled=await tx.query<{creator_id:string;work_id:string;share:string;title:string}>('SELECT s.creator_id::text,s.work_id::text,s.share::text,w.title FROM creator_settlements s JOIN works w ON w.id=s.work_id WHERE s.checkpoint_id=$1',[checkpoint.id]);
    for(const row of settled.rows)await notify(tx,{userId:row.creator_id,kind:'settlement',workId:row.work_id,body:`「${row.title}」 정산 ${row.share}펄이 GIWA에 기록됐어요.`});
   });
  }catch(error){
   // A reverted commit is retried with a fresh transaction.
   await db.query("UPDATE ledger_checkpoints SET status='pending',tx_hash=NULL,error=$2 WHERE id=$1",[checkpoint.id,String((error as Error).message??error).slice(0,300)]);
  }
 }
 return {async run(){
  if(running||!chain.canCommit)return;running=true;
  try{await advance();await createCheckpoint();await advance();}finally{running=false;}
 }};
}

export interface ProofItem {leaf:LedgerLeaf;leafHash:Hex;proof:Hex[];checkpoint:CheckpointProof}
export interface SettlementProofItem {leaf:SettlementLeaf;leafHash:Hex;proof:Hex[];checkpoint:CheckpointProof}
export interface CheckpointProof {index:number;fromSeq:string;toSeq:string;root:Hex;txHash:Hex;blockNumber:string;explorerUrl:string}
/** Owner-only Merkle proofs for anchored ledger rows and creator settlements. */
export function createProofService({db,chain}:{db:Database;chain:LedgerChain}){
 const cache=new Map<string,Awaited<ReturnType<typeof checkpointLeaves>>>();
 async function leavesFor(checkpoint:CheckpointRow){
  let value=cache.get(checkpoint.id);
  if(!value){value=await checkpointLeaves(db,checkpoint);if(value.hashes.length!==checkpoint.leaf_count||merkleRoot(value.hashes).toLowerCase()!==checkpoint.root.toLowerCase())throw new Error('checkpoint leaves do not match root');
   cache.set(checkpoint.id,value);if(cache.size>20)cache.delete(cache.keys().next().value!);}
  return value;
 }
 const describe=(checkpoint:CheckpointRow):CheckpointProof=>({index:checkpoint.chain_index!,fromSeq:checkpoint.from_seq,toSeq:checkpoint.to_seq,root:checkpoint.root,
  txHash:checkpoint.tx_hash!,blockNumber:checkpoint.block_number!,explorerUrl:`${chain.explorerUrl}/tx/${checkpoint.tx_hash}`});
 const anchoredColumns="id::text,from_seq::text,to_seq::text,root,leaf_count,status,chain_index,tx_hash,block_number::text,created_at::text";
 return {
  async anchoredThrough():Promise<string>{
   return (await db.query<{to_seq:string|null}>("SELECT max(to_seq)::text AS to_seq FROM ledger_checkpoints WHERE status='anchored'")).rows[0].to_seq??'0';
  },
  async entryProofs(userId:string,entryId:string):Promise<ProofItem[]>{
   const {rows}=await db.query<{seq:string}>(`SELECT l.seq::text FROM credit_ledger l WHERE l.user_id=$1 AND (l.id::text=$2 OR l.turn_request_id=(
     SELECT turn_request_id FROM credit_ledger WHERE id::text=$2 AND user_id=$1)) ORDER BY l.seq`,[userId,entryId]);
   const items:ProofItem[]=[];
   for(const {seq} of rows){
    const checkpoint=(await db.query<CheckpointRow>(`SELECT ${anchoredColumns} FROM ledger_checkpoints WHERE status='anchored' AND from_seq<$1::bigint AND to_seq>=$1::bigint`,[seq])).rows[0];
    if(!checkpoint)continue;
    const leaves=await leavesFor(checkpoint),index=leaves.entries.findIndex(row=>row.seq===seq);
    items.push({leaf:leaves.ledger[index],leafHash:leaves.hashes[index],proof:merkleProof(leaves.hashes,index),checkpoint:describe(checkpoint)});
   }
   return items;
  },
  async settlements(creatorId:string){
   const {rows}=await db.query<{checkpoint_id:string;work_id:string;title:string;spent:string;share:string;status:string;created_at:string}>(`SELECT s.checkpoint_id::text,s.work_id::text,w.title,s.spent::text,s.share::text,c.status,c.created_at::text
    FROM creator_settlements s JOIN works w ON w.id=s.work_id JOIN ledger_checkpoints c ON c.id=s.checkpoint_id WHERE s.creator_id=$1 ORDER BY s.checkpoint_id DESC,w.title LIMIT 100`,[creatorId]);
   const totals=(await db.query<{spent:string|null;share:string|null}>('SELECT sum(spent)::text AS spent,sum(share)::text AS share FROM creator_settlements WHERE creator_id=$1',[creatorId])).rows[0];
   const items=[];
   for(const row of rows){
    let proof:SettlementProofItem|null=null;
    if(row.status==='anchored'){
     const checkpoint=(await db.query<CheckpointRow>(`SELECT ${anchoredColumns} FROM ledger_checkpoints WHERE id=$1`,[row.checkpoint_id])).rows[0];
     const leaves=await leavesFor(checkpoint),offset=leaves.ledger.length+leaves.settlements.findIndex(item=>item.work_id===row.work_id);
     proof={leaf:leaves.settled[offset-leaves.ledger.length],leafHash:leaves.hashes[offset],proof:merkleProof(leaves.hashes,offset),checkpoint:describe(checkpoint)};
    }
    items.push({workId:row.work_id,title:row.title,spent:Number(row.spent),share:Number(row.share),status:row.status==='anchored'?'anchored' as const:'pending' as const,createdAt:new Date(row.created_at).toISOString(),proof});
   }
   return {totalSpent:Number(totals.spent??0),totalShare:Number(totals.share??0),items};
  },
 };
}
