import {HomeSearch} from './HomeSearch';
import {officialTag} from '../../shared/contracts';
import type {ReactNode} from 'react';
import {Compass,House,MessageCircle,PenLine,Search,UserRound} from 'lucide-react';
import {useReader} from './ReaderProvider';
import {ChatList} from '../chat/ChatList';
import './reader.css';
import './discovery-ui.css';
import './polish.css';
import {ReaderAccountMenu} from './ReaderAccountMenu';
import {HeaderNotifications} from './HeaderNotifications';
import {HeaderCredits} from './HeaderCredits';
import {SiteFooter} from '../../ui/SiteFooter';
const IrukaMark=(_props:{size?:number})=><img className="reader-nav-mark" src="/brand/iruka-logomark.svg" alt="" width="20" height="20"/>;
export function ReaderLayout({children,active='home',chat=false,headerSearch}:{children:ReactNode;active?:string;chat?:boolean;headerSearch?:ReactNode}){
 const {href,development}=useReader();
 // Every browsing page shares home's header search so the top bar reads the same everywhere.
 headerSearch??=(!chat&&active!=='login'?<HomeSearch/>:undefined);
 return <div className={`reader ${chat?'reader--chat':''} ${headerSearch?'reader--home':''}`}>
  {development&&<div className="reader-dev" role="status">개발 미리보기 · 테스트 응답</div>}
  <div className="reader-layout"><aside className="reader-sidebar"><a className="reader-wordmark" href={href('/')}><img src="/brand/iruka-logomark.svg" alt="" width="42" height="42"/><img className="reader-brand-name" src="/brand/iruka-wordmark-small.webp" alt="Iruka" width="120" height="37"/><span>이야기가 이어지는 곳</span></a>
   <nav aria-label="작품 메뉴">{[{id:'home',path:'/',label:'홈',Icon:House},{id:'search',path:'/search',label:'탐색',Icon:Compass},{id:'only',path:`/tags/${encodeURIComponent(officialTag)}`,label:'Iruka ONLY',Icon:IrukaMark},{id:'chats',path:'/chats',label:'내 대화',Icon:MessageCircle},{id:'studio',path:'/studio',label:'스튜디오',Icon:PenLine}].map(({id,path,label,Icon})=><a key={id} href={href(path)} aria-current={active===id?'page':undefined}><Icon size={20}/>{label}</a>)}</nav>
   <ChatList compact/><a className="reader-account" href={href('/account')}><UserRound size={18}/>내 계정</a></aside>
   <div className="reader-main">{!chat&&<header className="reader-top"><a className="reader-mobile-brand" href={href('/')} aria-label="Iruka 홈"><img src="/brand/iruka-logomark.svg" alt="" width="32" height="32"/></a>{headerSearch??<span className="reader-location">{({home:"홈",search:"탐색",only:"Iruka ONLY",ranking:"랭킹",work:"작품 상세",chats:"내 대화",favorites:"찜한 작품",notifications:"알림",studio:"크리에이터 스튜디오",account:"내 계정",credits:"내 펄",personas:"내 페르소나",login:"로그인"} as Record<string,string>)[active]??"Iruka"}</span>}<div className="reader-top-actions">{!headerSearch&&<a aria-label="작품 검색" href={href('/search')}><Search size={21}/></a>}{active!=='login'&&<><HeaderNotifications/><HeaderCredits/><ReaderAccountMenu/></>}</div></header>}
    {children}{!chat&&<SiteFooter/>}</div></div>
  <nav className="reader-mobile-nav" aria-label="모바일 메뉴"><a href={href('/')} aria-current={active==='home'?'page':undefined}><House size={20}/>홈</a><a href={href('/chats')} aria-current={active==='chats'?'page':undefined}><MessageCircle size={20}/>대화</a><a href={href('/studio')} aria-current={active==='studio'?'page':undefined}><PenLine size={20}/>만들기</a><a href={href('/account')} aria-current={active==='account'?'page':undefined}><UserRound size={20}/>계정</a></nav>
 </div>;
}
