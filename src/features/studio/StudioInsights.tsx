import {useEffect,useMemo,useState} from 'react';
import {getAccessToken} from '@privy-io/react-auth';
import {BarChart3} from 'lucide-react';
import {createApiClient} from '../../shared/apiClient';
import type {StudioDraft} from './types';

interface Insights {plays:number;readers:number;episodes:Record<string,number>;options:Record<string,number>;endings:Record<string,number>}
const percent=(part:number,whole:number)=>whole?Math.round(part/whole*100):0;
/** Creator-only reader insights for a published work: where readers stop, how they choose, which endings they reach. */
export function StudioInsights({workId,draft,enabled}:{workId:string;draft:StudioDraft;enabled:boolean}){
 const api=useMemo(()=>createApiClient({getAccessToken:()=>enabled?getAccessToken():Promise.resolve(null)}),[enabled]);
 const [data,setData]=useState<Insights|null>(null);
 useEffect(()=>{let active=true;api.request<Insights>(`/api/studio/works/${encodeURIComponent(workId)}/insights`).then(r=>{if(active)setData(r.data);},()=>{});return()=>{active=false;};},[api,workId]);
 if(!data)return null;
 const episodes=draft.publicSnapshot.episodes??[],endings=draft.privateConfig.endings;
 return <details className="studio-insights" open><summary><BarChart3 size={16} aria-hidden="true"/>독자 통계 <span>플레이 {data.plays} · 독자 {data.readers}명</span></summary>
  {!data.plays?<p className="studio-help">아직 플레이한 독자가 없어요.</p>:<div className="studio-insights-body">
   {!!episodes.length&&<section><h4>회차 완료율</h4>{episodes.map((ep,i)=>{const n=data.episodes[ep.id]??0;return <div className="studio-bar" key={ep.id}><span>{i+1}화 {ep.title}</span><i><em style={{width:`${percent(n,data.plays)}%`}}/></i><b>{percent(n,data.plays)}%</b></div>;})}</section>}
   {episodes.filter(ep=>ep.choice?.options.length).map(ep=>{const total=ep.choice!.options.reduce((sum,o)=>sum+(data.options[o.id]??0),0);return <section key={ep.id}><h4>갈림길 · {ep.choice!.prompt||ep.title}</h4>{ep.choice!.options.map(o=><div className="studio-bar" key={o.id}><span>{o.label}</span><i><em style={{width:`${percent(data.options[o.id]??0,total)}%`}}/></i><b>{percent(data.options[o.id]??0,total)}%</b></div>)}</section>;})}
   {!!endings.length&&<section><h4>엔딩 도달</h4>{endings.map(e=><div className="studio-bar" key={e.id}><span>{e.title||'이름 없는 엔딩'}</span><i><em style={{width:`${percent(data.endings[e.id]??0,data.plays)}%`}}/></i><b>{data.endings[e.id]??0}회</b></div>)}</section>}
  </div>}
 </details>;
}
