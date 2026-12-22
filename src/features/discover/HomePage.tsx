import type {RoutePageProps} from '../../routes/paths';
import {Compass,Search} from 'lucide-react';
import {officialTag} from '../../shared/contracts';
import {ReaderLayout} from './ReaderLayout';
import {useReader} from './ReaderProvider';
import {useResource} from './useResource';
import {ResourceState} from './ResourceState';
import {WorkGridLoading} from './WorkGrid';
import {ChatList} from '../chat/ChatList';
import {HomeSearch} from './HomeSearch';
import {HomeMasthead} from './HomeMasthead';
import {HomeShelves} from './HomeShelves';
import {buildHomeShelves,getUsefulTags} from './buildHomeShelves';
import {GenreFace} from '../../ui/GenreFace';
import './home-discovery.css';
export default function HomePage(_props:RoutePageProps){
 const {api,href}=useReader();
 const works=useResource(()=>api.listWorks(),[api],'works');
 // Secondary shelves: a failed request only hides its own shelf.
 const only=useResource(()=>api.listWorks({tag:officialTag}),[api],'works-only');const ranking=useResource(()=>api.getRanking(),[api],'ranking');
 const tags=getUsefulTags(works.data??[]).slice(0,12).map(({tag})=>tag);
 const shelves=buildHomeShelves({works:works.data??[],only:only.data??[],ranking:ranking.data??[]});
 return <ReaderLayout headerSearch={<HomeSearch/>}><div className="reader-content discovery-page home-discovery">
  <h1 className="home-sr-only">Iruka 작품 탐색</h1>
  <HomeMasthead works={works.data??[]} loading={works.loading&&!works.data}/>
  <nav className="home-browse-nav" aria-label="작품 탐색"><a href={href('/')} aria-current="page"><Compass size={18}/>발견</a><a href={href('/search')}><Search size={18}/>전체 작품</a></nav>
  <div className="home-tags" aria-label="장르와 태그"><a className="genre-tile genre-tile--all" aria-current="page" href={href('/')}>전체</a>{tags.map(tag=><a key={tag} className="genre-tile" href={href(`/tags/${encodeURIComponent(tag)}`)}><GenreFace tag={tag} size={92}/><span>{tag}</span></a>)}</div>
  <div className="home-continue"><ChatList hideWhenSignedOut/></div>
  {works.loading?<WorkGridLoading/>:works.error?<ResourceState error={works.error} retry={works.reload}/>:shelves.length?<HomeShelves shelves={shelves}/>:<ResourceState empty="공개된 작품이 아직 없어요."/>}
 </div></ReaderLayout>;
}
