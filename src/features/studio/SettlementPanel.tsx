import {useCallback,useEffect,useMemo,useState} from 'react';
import {getAccessToken,usePrivy,useWallets} from '@privy-io/react-auth';
import {ExternalLink,ShieldCheck,Wallet} from 'lucide-react';
import type {Hex} from 'viem';
import {ApiClientError,createApiClient} from '../../shared/apiClient';
import {Button} from '../../ui';
import {PearlIcon} from '../../ui/PearlIcon';
import {claimSettlements,formatCoin,pickWallet,verifySettlement,walletError,type ClaimDto,type SettlementProof} from '../wallet/chainLedger';

interface SettlementItem {workId:string;title:string;spent:number;paidSpent:number;payout:string;status:'pending'|'anchored'|'claimed';createdAt:string;proof:SettlementProof|null}
export interface Settlements {contract:Hex;explorerUrl:string;totalSpent:number;totalPaidSpent:number;claimable:string;claimed:string;items:SettlementItem[]}
type Claim={state:'idle'}|{state:'busy';label:string}|{state:'done';amount:string;url:string}|{state:'error';message:string};
const format=(value:number)=>value.toLocaleString('ko-KR');

/** Creator settlements: pearls readers used on each work, and the USDT the creator can move to their own wallet. */
export function SettlementPanel({enabled}:{enabled:boolean}){
 const api=useMemo(()=>createApiClient({getAccessToken:()=>enabled?getAccessToken():Promise.resolve(null)}),[enabled]);
 const [data,setData]=useState<Settlements|null>(null);
 const load=useCallback(()=>api.request<Settlements>('/api/credits/settlements').then(response=>response.data),[api]);
 useEffect(()=>{if(!enabled)return;let active=true;load().then(value=>{if(active)setData(value);},()=>{});return()=>{active=false;};},[load,enabled]);
 if(!data)return null;
 return <SettlementView data={data} claim={<ClaimButton claimable={data.claimable} explorerUrl={data.explorerUrl} prepare={wallet=>api.request<ClaimDto>('/api/credits/settlements/claim',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({wallet})}).then(response=>response.data)}
  onClaimed={()=>void load().then(setData,()=>{})}/>}/>;
}
function ClaimButton({claimable,explorerUrl,prepare,onClaimed}:{claimable:string;explorerUrl:string;prepare:(wallet:string)=>Promise<ClaimDto>;onClaimed:()=>void}){
 const {linkWallet}=usePrivy();const {wallets}=useWallets();const wallet=pickWallet(wallets);
 const [claim,setClaim]=useState<Claim>({state:'idle'});
 async function receive(){
  if(!wallet||claim.state==='busy')return;
  try{
   setClaim({state:'busy',label:'정산 준비 중…'});
   const prepared=await prepare(wallet.address);
   setClaim({state:'busy',label:'지갑에서 승인해 주세요'});
   const hash=await claimSettlements(wallet,prepared,()=>setClaim({state:'busy',label:'거래 확인 중…'}));
   setClaim({state:'done',amount:prepared.total,url:`${explorerUrl}/tx/${hash}`});onClaimed();
  }catch(error){setClaim({state:'error',message:error instanceof ApiClientError?error.message:walletError(error,'정산을 받지 못했어요. 수수료로 쓸 BNB가 있는지 확인해 주세요.')});}
 }
 return <>
  {!wallet?<Button variant="secondary" onClick={()=>linkWallet()}><Wallet size={16}/>받을 지갑 연결</Button>:
   <Button disabled={claim.state==='busy'||claimable==='0'} onClick={()=>void receive()}>{claim.state==='busy'?claim.label:'지갑으로 받기'}</Button>}
  {wallet&&<small>받는 지갑 {wallet.address.slice(0,6)}…{wallet.address.slice(-4)}</small>}
  {claim.state==='done'&&<p role="status" className="studio-claim-done">{formatCoin(claim.amount)} USDT를 받았어요. <a href={claim.url} target="_blank" rel="noreferrer">거래 보기<ExternalLink size={12}/></a></p>}
  {claim.state==='error'&&<p role="alert" className="studio-claim-error">{claim.message}</p>}
 </>;
}
export function SettlementView({data,claim}:{data:Settlements;claim:React.ReactNode}){
 const [checks,setChecks]=useState<Record<string,'checking'|'ok'|'fail'>>({});
 const key=(item:SettlementItem)=>`${item.proof?.checkpoint.index}-${item.workId}`;
 async function check(item:SettlementItem){
  if(!item.proof)return;setChecks(value=>({...value,[key(item)]:'checking'}));
  const ok=await verifySettlement(data.contract,item.proof).catch(()=>false);
  setChecks(value=>({...value,[key(item)]:ok?'ok':'fail'}));
 }
 return <section className="studio-settlement" aria-labelledby="studio-settlement-title">
  <div className="studio-settlement-head"><h2 id="studio-settlement-title">정산</h2><span>독자가 충전한 펄을 내 작품에 쓰면 절반이 내 몫이에요 · 무료 펄은 빼고 계산해요 · <a href="/ledger">공개 장부</a></span></div>
  <dl className="studio-settlement-totals">
   <div className="studio-settlement-claim"><dt>받을 정산</dt><dd>{formatCoin(data.claimable)} <small>USDT</small></dd>{claim}</div>
   <div><dt>받은 정산</dt><dd>{formatCoin(data.claimed)} <small>USDT</small></dd></div>
   <div><dt>독자가 쓴 펄</dt><dd><PearlIcon size={16}/>{format(data.totalSpent)}</dd><small>그중 충전한 펄 {format(data.totalPaidSpent)}</small></div>
  </dl>
  {data.items.length===0?<p className="studio-settlement-empty">아직 정산 기록이 없어요. 독자가 대화를 시작하면 다음 기록 때 반영돼요.</p>:
  <ul className="studio-settlement-list">{data.items.map(item=>{const state=checks[key(item)];return <li key={`${item.createdAt}-${item.workId}`}>
   <div><strong>{item.title}</strong><time dateTime={item.createdAt}>{new Intl.DateTimeFormat('ko-KR',{dateStyle:'medium',timeStyle:'short',timeZone:'Asia/Seoul'}).format(new Date(item.createdAt))} <span>펄 {format(item.spent)}개 중 충전 {format(item.paidSpent)}개</span></time></div>
   <div className="studio-settlement-value"><span><b>{formatCoin(item.payout)} USDT</b>{item.status==='claimed'&&' · 받음'}</span>
    {item.status==='pending'||!item.proof?<span className="entry-verify entry-verify--pending">기록 대기</span>:
     state==='ok'?<a className="entry-verify entry-verify--ok" href={item.proof.checkpoint.explorerUrl} target="_blank" rel="noreferrer"><ShieldCheck size={12}/>기록 확인됨<ExternalLink size={11}/></a>:
     <button className={`entry-verify${state==='fail'?' entry-verify--fail':''}`} disabled={state==='checking'} onClick={()=>void check(item)}><ShieldCheck size={12}/>{state==='checking'?'확인 중…':state==='fail'?'확인 실패 · 다시 시도':'기록 확인'}</button>}
   </div>
  </li>;})}</ul>}
 </section>;
}
