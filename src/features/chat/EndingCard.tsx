import {useEffect,useState} from 'react';
import {Share2,Check} from 'lucide-react';
import {useReader} from '../discover/ReaderProvider';
import type {EndingCollection} from '../discover/readerApi';

/** Ending reached: title, the author's closing passage, how many of the work's endings this reader has seen, and a share action. */
export function EndingCard({workId,title,text,workTitle,live=false}:{workId:string;title:string;text?:string;workTitle?:string;live?:boolean}){
 const {api,href}=useReader();const [collection,setCollection]=useState<EndingCollection|null>(null);const [copied,setCopied]=useState(false);
 useEffect(()=>{if(live)return;let active=true;api.getEndings(workId).then(value=>{if(active)setCollection(value);}).catch(()=>{});return()=>{active=false;};},[api,workId,live]);
 async function share(){
  const url=new URL(href(`/works/${encodeURIComponent(workId)}`),window.location.href).toString();
  const text=`「${workTitle??'Iruka'}」에서 '${title}' 엔딩을 봤어요.${collection?` (${collection.reached}/${collection.total})`:''}`;
  try{if(navigator.share){await navigator.share({title:title,text,url});return;}await navigator.clipboard.writeText(`${text} ${url}`);setCopied(true);setTimeout(()=>setCopied(false),2000);}catch{/* dismissed */}
 }
 return <section className="chat-ending">
  <span>엔딩</span><h2>{title}</h2>
  {text&&<p className="chat-ending-text">{text}</p>}
  {collection&&collection.total>0&&<p className="chat-ending-count">엔딩 {collection.reached} / {collection.total} 달성{collection.total>collection.reached&&<> · 아직 못 본 엔딩 {collection.total-collection.reached}개</>}</p>}
  {!live&&<div className="chat-ending-actions"><button type="button" onClick={()=>void share()}>{copied?<Check size={15}/>:<Share2 size={15}/>}{copied?'복사됨':'엔딩 공유'}</button><a href={href(`/works/${encodeURIComponent(workId)}#work-endings`)}>엔딩 모음 보기</a></div>}
 </section>;
}
