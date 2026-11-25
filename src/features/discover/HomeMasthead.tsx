import {useEffect,useState} from 'react';
import {ArrowRight,ChevronLeft,ChevronRight} from 'lucide-react';
import {officialTag,type PublicWorkDto} from '../../shared/contracts';
import {useReader} from './ReaderProvider';

const safeUrl=(url?:string|null)=>!!url&&/^(https?:\/\/|\/[^/])/.test(url);
const brandArt='/illustrations/story-portal-v1.jpg';
const artOf=(work:PublicWorkDto)=>safeUrl(work.bannerUrl)?work.bannerUrl!:work.coverUrl!;

/** Key-art carousel: the active work fills a wide slide, the next works peek beside it. */
export function HomeMasthead({works}:{works:PublicWorkDto[]}){
 const {href}=useReader();const [index,setIndex]=useState(0);const [failed,setFailed]=useState<string[]>([]);const [paused,setPaused]=useState(false);
 // Official works first, then works with endings; otherwise newest order is kept.
 const rank=(work:PublicWorkDto)=>(work.tags.includes(officialTag)?0:2)+(work.endingCount>0?0:1);
 const featured=[...works].sort((a,b)=>rank(a)-rank(b)).filter(work=>work.publishedVersionId&&safeUrl(work.coverUrl)&&!failed.includes(work.id)).slice(0,6);
 const count=featured.length;const current=index<count?index:0;
 useEffect(()=>{
  if(count<2||paused||window.matchMedia?.('(prefers-reduced-motion: reduce)').matches)return;
  const timer=window.setInterval(()=>setIndex(value=>(value+1)%count),6000);return()=>window.clearInterval(timer);
 },[count,paused]);
 if(!count)return <section className="home-masthead home-masthead--brand" aria-label="Iruka 소개">
  <img className="home-masthead-art" src={brandArt} alt=""/>
  <div className="home-masthead-copy"><span className="home-masthead-label">YOUR NEXT STORY</span><h1>결말까지 가는<br/>이야기</h1><p>당신의 선택이 결말을 바꿔요.</p>
   <a className="home-masthead-link" href="#home-works">이야기 둘러보기<ArrowRight size={18} aria-hidden="true"/></a></div>
 </section>;
 const work=featured[current];const link=href(`/works/${encodeURIComponent(work.id)}`);
 const peeks=Array.from({length:Math.min(3,count-1)},(_,i)=>featured[(current+1+i)%count]);
 const badge=work.tags.includes(officialTag)?'Iruka ONLY':null;
 const move=(step:number)=>setIndex((current+step+count)%count);
 return <section className="home-masthead" aria-label="추천 작품" aria-roledescription="캐러셀" onMouseEnter={()=>setPaused(true)} onMouseLeave={()=>setPaused(false)} onFocus={()=>setPaused(true)} onBlur={()=>setPaused(false)}>
  {count>2&&<button className="home-masthead-peek home-masthead-peek--prev" onClick={()=>move(-1)} aria-label="이전 작품"><img src={featured[(current-1+count)%count].coverUrl!} alt=""/></button>}
  <div className="home-masthead-stage">
  <a className="home-masthead-slide" href={link} aria-live="polite">
   {featured.map((item,i)=>{const src=artOf(item);return <img key={item.id} className={`home-masthead-art ${src===item.coverUrl?'home-masthead-art--cover':''} ${i===current?'is-active':''}`} src={src} alt="" loading={i===current?'eager':'lazy'} onError={()=>{setFailed(items=>[...items,item.id]);setIndex(0);}}/>;})}
   <span className="home-masthead-shade"/>
   <span className="home-masthead-copy" key={work.id}>
    {badge&&<span className="home-masthead-badge">{badge}</span>}
    <strong className="home-masthead-title" title={work.title}>{work.title}</strong>
    <span className="home-masthead-tagline">{work.tagline??work.description}</span>
    <span className="home-masthead-link">자세히 보기<ArrowRight size={16} aria-hidden="true"/></span>
   </span>
   {count>1&&<span className="home-masthead-count">{current+1} / {count}</span>}
  </a>
  {count>1&&<button className="home-masthead-next" onClick={()=>move(1)} aria-label="다음 작품"><ChevronRight size={20}/></button>}
  {count>1&&<button className="home-masthead-prev" onClick={()=>move(-1)} aria-label="이전 작품 보기"><ChevronLeft size={20}/></button>}
  </div>
  {peeks.map((item,i)=><button key={`${item.id}-${i}`} className="home-masthead-peek" onClick={()=>move(i+1)} aria-label={`${item.title} 보기`}><img src={item.coverUrl!} alt=""/></button>)}
 </section>;
}
