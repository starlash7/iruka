import {useEffect,useState} from 'react';
import {ChevronRight,GitBranch,Share2,Trophy} from 'lucide-react';
import {Modal} from '../../ui';
import {useReader} from '../discover/ReaderProvider';
import {storyArt} from '../media/storyArt';
import type {EndingCollection} from '../discover/readerApi';
import {EndingShare} from './EndingShare';

/** Ending reached: title, the author's closing passage, how many of the work's endings this reader has seen, and what to do next. */
export function EndingCard({workId,title,text,workTitle='Iruka',artUrl=null,live=false,onReturn}:{onReturn?:()=>void;workId:string;title:string;text?:string;workTitle?:string;artUrl?:string|null;live?:boolean}){
 const {api,href}=useReader();const [collection,setCollection]=useState<EndingCollection|null>(null);const [sharing,setSharing]=useState(false);
 useEffect(()=>{if(live)return;let active=true;api.getEndings(workId).then(value=>{if(active)setCollection(value);}).catch(()=>{});return()=>{active=false;};},[api,workId,live]);
 const work=href(`/works/${encodeURIComponent(workId)}`),left=collection?collection.total-collection.reached:0;
 return <section className="chat-ending">
  {artUrl&&<img className="chat-ending-art" {...storyArt(artUrl,740)} alt=""/>}
  <span className="chat-ending-kicker"><Trophy size={15} aria-hidden="true"/>엔딩</span><h2>{title}</h2>
  {text&&<p className="chat-ending-text">{text}</p>}
  {!live&&<>
   <div className="chat-ending-progress">
    {collection&&collection.total>0&&<><div aria-hidden="true">{Array.from({length:collection.total},(_,index)=><i key={index} className={index<collection.reached?'is-reached':undefined}/>)}</div>
    <p>엔딩 {collection.reached} / {collection.total} 달성{left>0&&<> · 아직 못 본 엔딩 {left}개</>}</p></>}
    <a href={`${work}#work-endings`}>엔딩 모음 보기<ChevronRight size={15} aria-hidden="true"/></a>
   </div>
   <div className="ending-buttons">
    {onReturn&&<button type="button" className="is-main" onClick={onReturn}><GitBranch size={17} aria-hidden="true"/>갈림길로 돌아가기</button>}
    <button type="button" className={onReturn?undefined:'is-main is-wide'} onClick={()=>setSharing(true)}><Share2 size={17} aria-hidden="true"/>엔딩 공유</button>
   </div>
   <Modal open={sharing} title="엔딩 공유" onClose={()=>setSharing(false)}>{sharing&&<EndingShare title={title} workTitle={workTitle} collection={collection} artUrl={artUrl} url={new URL(work,window.location.href).toString()}/>}</Modal>
  </>}
 </section>;
}
