import {useEffect,useState} from 'react';
import {Share2,Check,Download,GitBranch} from 'lucide-react';
import {useReader} from '../discover/ReaderProvider';
import type {EndingCollection} from '../discover/readerApi';
import {createEndingImage,shareEnding} from './endingImage';

/** Ending reached: title, the author's closing passage, how many of the work's endings this reader has seen, and ways to share it. */
export function EndingCard({workId,title,text,workTitle='Iruka',artUrl=null,live=false,onReturn}:{onReturn?:()=>void;workId:string;title:string;text?:string;workTitle?:string;artUrl?:string|null;live?:boolean}){
 const {api,href}=useReader();const [collection,setCollection]=useState<EndingCollection|null>(null);const [image,setImage]=useState<{file:File;url:string}|null>(null);const [copied,setCopied]=useState(false);
 // The picture is ready before the button is pressed: Safari refuses to share anything made after the tap.
 useEffect(()=>{
  if(live)return;let active=true,made:string|null=null;
  void (async()=>{
   const value=await api.getEndings(workId).catch(()=>null);if(!active)return;setCollection(value);
   const file=await createEndingImage({title,workTitle,collection:value,address:window.location.host},artUrl).catch(()=>null);
   if(active&&file){made=URL.createObjectURL(file);setImage({file,url:made});}
  })();
  return()=>{active=false;if(made)URL.revokeObjectURL(made);};
 },[api,workId,title,workTitle,artUrl,live]);
 async function share(){
  const url=new URL(href(`/works/${encodeURIComponent(workId)}`),window.location.href).toString();
  if(await shareEnding({title,workTitle,collection,url,image:image?.file??null},navigator)==='copied'){setCopied(true);setTimeout(()=>setCopied(false),2000);}
 }
 return <section className="chat-ending">
  <span>엔딩</span><h2>{title}</h2>
  {text&&<p className="chat-ending-text">{text}</p>}
  {collection&&collection.total>0&&<p className="chat-ending-count">엔딩 {collection.reached} / {collection.total} 달성{collection.total>collection.reached&&<> · 아직 못 본 엔딩 {collection.total-collection.reached}개</>}</p>}
  {!live&&<div className="chat-ending-actions">{onReturn&&<button type="button" className="chat-ending-return" onClick={onReturn}><GitBranch size={15}/>갈림길로 돌아가기</button>}<button type="button" onClick={()=>void share()}>{copied?<Check size={15}/>:<Share2 size={15}/>}{copied?'복사됨':'엔딩 공유'}</button>{image&&<a href={image.url} download={image.file.name}><Download size={15}/>이미지 저장</a>}<a href={href(`/works/${encodeURIComponent(workId)}#work-endings`)}>엔딩 모음 보기</a></div>}
 </section>;
}
