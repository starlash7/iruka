import {useEffect,useMemo,useState} from 'react';
import {getAccessToken} from '@privy-io/react-auth';
import {ExternalLink,ShieldCheck} from 'lucide-react';
import type {Hex} from 'viem';
import {createApiClient} from '../../shared/apiClient';
import {PearlIcon} from '../../ui/PearlIcon';
import {verifySettlement,type SettlementProof} from '../wallet/giwaLedger';

interface SettlementItem {workId:string;title:string;spent:number;share:number;status:'anchored'|'pending';createdAt:string;proof:SettlementProof|null}
interface Settlements {contract:Hex;totalSpent:number;totalShare:number;items:SettlementItem[]}
const format=(value:number)=>value.toLocaleString('ko-KR');

/** Creator settlement records: pearls readers spent on each work and the creator share, each provable against the GIWA checkpoint. */
export function SettlementPanel({enabled}:{enabled:boolean}){
 const api=useMemo(()=>createApiClient({getAccessToken:()=>enabled?getAccessToken():Promise.resolve(null)}),[enabled]);
 const [data,setData]=useState<Settlements|null>(null);
 const [checks,setChecks]=useState<Record<string,'checking'|'ok'|'fail'>>({});
 useEffect(()=>{if(!enabled)return;let active=true;api.request<Settlements>('/api/credits/settlements').then(r=>{if(active)setData(r.data);},()=>{});return()=>{active=false;};},[api,enabled]);
 if(!data)return null;
 const key=(item:SettlementItem)=>`${item.proof?.checkpoint.index}-${item.workId}`;
 async function check(item:SettlementItem){
  if(!item.proof||!data)return;setChecks(value=>({...value,[key(item)]:'checking'}));
  const ok=await verifySettlement(data.contract,item.proof).catch(()=>false);
  setChecks(value=>({...value,[key(item)]:ok?'ok':'fail'}));
 }
 return <section className="studio-settlement" aria-labelledby="studio-settlement-title">
  <div className="studio-settlement-head"><h2 id="studio-settlement-title">정산 내역</h2><span>독자가 내 작품에 쓴 펄과 내 몫 · 매시간 GIWA에 기록돼요</span></div>
  <dl className="studio-settlement-totals"><div><dt>누적 사용 펄</dt><dd><PearlIcon size={16}/>{format(data.totalSpent)}</dd></div><div><dt>내 정산 몫</dt><dd><PearlIcon size={16}/>{format(data.totalShare)}</dd></div></dl>
  {data.items.length===0?<p className="studio-settlement-empty">아직 정산 기록이 없어요. 독자가 대화를 시작하면 다음 기록 때 반영돼요.</p>:
  <ul className="studio-settlement-list">{data.items.map(item=>{const state=checks[key(item)];return <li key={`${item.createdAt}-${item.workId}`}>
   <div><strong>{item.title}</strong><time dateTime={item.createdAt}>{new Intl.DateTimeFormat('ko-KR',{dateStyle:'medium',timeStyle:'short',timeZone:'Asia/Seoul'}).format(new Date(item.createdAt))}</time></div>
   <div className="studio-settlement-value"><span>사용 {format(item.spent)} · 몫 <b>{format(item.share)}</b></span>
    {item.status!=='anchored'||!item.proof?<span className="entry-verify entry-verify--pending">GIWA 기록 대기</span>:
     state==='ok'?<a className="entry-verify entry-verify--ok" href={item.proof.checkpoint.explorerUrl} target="_blank" rel="noreferrer"><ShieldCheck size={12}/>체인 검증 완료<ExternalLink size={11}/></a>:
     <button className={`entry-verify${state==='fail'?' entry-verify--fail':''}`} disabled={state==='checking'} onClick={()=>void check(item)}><ShieldCheck size={12}/>{state==='checking'?'검증 중…':state==='fail'?'검증 실패 · 다시 시도':'GIWA 검증'}</button>}
   </div>
  </li>;})}</ul>}
 </section>;
}
