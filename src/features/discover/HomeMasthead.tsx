import {useState} from 'react';
import {ArrowRight,ChevronLeft,ChevronRight} from 'lucide-react';
import {officialTag,type PublicWorkDto} from '../../shared/contracts';
import {useReader} from './ReaderProvider';
export function HomeMasthead({works}:{works:PublicWorkDto[]}){
 const {href}=useReader();const [index,setIndex]=useState(0);const [failed,setFailed]=useState<string[]>([]);
 // Official works first, then works with endings; otherwise newest order is kept.
 const rank=(work:PublicWorkDto)=>(work.tags.includes(officialTag)?0:2)+(work.endingCount>0?0:1);
 const featured=[...works].sort((a,b)=>rank(a)-rank(b)).filter(work=>work.publishedVersionId&&work.coverUrl&&/^(https?:\/\/|\/[^/])/.test(work.coverUrl)&&!failed.includes(work.coverUrl)).slice(0,3);
 const count=featured.length+1;const current=index<count?index:0;const work=current?featured[current-1]:null;
 function move(direction:number){setIndex((current+direction+count)%count);}
 return <section className={`home-masthead ${work?'home-masthead--work':''}`} aria-label="Iruka와 작품 둘러보기" aria-roledescription="캐러셀">
  <img className="home-masthead-art" src={work?.coverUrl??'/illustrations/story-portal-v1.jpg'} alt="" key={work?.coverUrl??'brand'} onError={()=>{if(work?.coverUrl){setFailed(items=>[...items,work.coverUrl!]);setIndex(0);}}}/>
  <div className="home-masthead-shade"/>
  {work&&<a className="home-featured-cover" href={href(`/works/${encodeURIComponent(work.id)}`)} aria-label={`${work.title} 표지와 상세`}><img src={work.coverUrl!} alt=""/></a>}
  <div className="home-masthead-copy" aria-live="polite">
   <span className="home-masthead-label">{work?[...work.tags.filter(tag=>tag!==officialTag).slice(0,2),...(work.endingCount>0?[`엔딩 ${work.endingCount}`]:[])].join(' · '):'YOUR NEXT STORY'}</span>
   {work?<h1 title={work.title}>{work.title}</h1>:<h1>결말까지 가는<br/>이야기</h1>}
   <p>{work?work.description:'당신의 선택이 결말을 바꿔요.'}</p>
   <a className="home-masthead-link" href={work?href(`/works/${encodeURIComponent(work.id)}`):'#home-works'}>{work?'작품 보기':'이야기 둘러보기'}<ArrowRight size={18} aria-hidden="true"/></a>
  </div>
  {count>1&&<div className="home-masthead-controls"><div className="home-masthead-dots">{Array.from({length:count},(_,i)=><button key={i} aria-label={`${i+1}번째 배너`} aria-pressed={current===i} onClick={()=>setIndex(i)}><span/></button>)}</div><span className="home-masthead-count">{current+1} / {count}</span><button onClick={()=>move(-1)} aria-label="이전 배너"><ChevronLeft size={18}/></button><button onClick={()=>move(1)} aria-label="다음 배너"><ChevronRight size={18}/></button></div>}
 </section>;
}
