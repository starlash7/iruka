import {RefreshCw} from 'lucide-react'
import {PearlIcon} from '../../ui/PearlIcon'
import {StateArtwork} from '../../ui/StateArtwork'
import {Button, Page} from '../../ui'
import type {CreditBalanceDto} from '../../shared/contracts'
import type {CreditHistoryEntry} from '../../../server/credits/index'
import './wallet.css'

/** Readers see one line per chat turn (its net use), like other story-chat apps. The hold → charge → refund steps
 * stay in the ledger; a turn that was fully refunded shows nothing. */
export function summarizeEntries(entries:CreditHistoryEntry[]){
 const rows:Array<{id:string;label:string;amount:number;createdAt:string}>=[];const turns=new Map<string,number>();
 for(const entry of entries){
  if(!entry.turnId){rows.push({id:entry.id,label:entry.kind==='grant'?'무료 지급':'조정',amount:entry.amount,createdAt:entry.createdAt});continue;}
  const index=turns.get(entry.turnId);
  if(index===undefined){turns.set(entry.turnId,rows.length);rows.push({id:entry.id,label:'대화',amount:entry.amount,createdAt:entry.createdAt});}
  else rows[index].amount+=entry.amount;
 }
 return rows.filter(row=>row.amount!==0);
}
export interface WalletViewProps {
 balance?:CreditBalanceDto; entries:CreditHistoryEntry[];busy:boolean;error?:string;nextCursor?:string|null;
 onRefresh:()=>void;onMore:()=>void;
}
export function WalletView({balance,entries,busy,error,nextCursor,onRefresh,onMore}:WalletViewProps) {
 return <Page className="credit-page" title="내 펄" description="이야기를 이어가는 데 쓴 펄을 확인하세요." actions={<Button variant="secondary" disabled={busy} onClick={onRefresh}><RefreshCw size={16}/>새로고침</Button>}>
  {busy&&<p role="status">불러오는 중…</p>}
  {error&&<p role="alert">{error}</p>}
  {balance&&<>
   <dl className="credit-balance"><div><dt><PearlIcon size={18}/>보유 펄</dt><dd>{balance.available.toLocaleString('ko-KR')}</dd></div></dl>
   <section aria-labelledby="credit-history-title"><h2 id="credit-history-title">사용 내역</h2>
    {summarizeEntries(entries).length===0?<div className="reader-state reader-state--empty"><StateArtwork/><p>아직 내역이 없어요.</p></div>:<ul className="credit-history">{summarizeEntries(entries).map(entry=><li key={entry.id}>
     <div><strong>{entry.label}</strong><time dateTime={entry.createdAt}>{new Intl.DateTimeFormat('ko-KR',{dateStyle:'medium',timeStyle:'short',timeZone:'Asia/Seoul'}).format(new Date(entry.createdAt))}</time></div>
     <div className="credit-entry-value"><strong>{entry.amount>0?'+':''}{entry.amount.toLocaleString('ko-KR')}</strong></div>
    </li>)}</ul>}
    {nextCursor&&<Button variant="secondary" disabled={busy} onClick={onMore}>더 보기</Button>}
   </section>
  </>}
 </Page>
}
