import {officialTag,type PublicWorkDto} from '../../shared/contracts.ts';
/** wide: key-art cards. rank: big numbers, real activity only. poster: covers. spotlight: one lead work beside covers. */
export type ShelfLayout='wide'|'rank'|'poster'|'spotlight';
export interface HomeShelf {id:string;layout?:ShelfLayout;title:string;works:PublicWorkDto[];moreHref?:string;tag?:string}
const shelfSize=20,tagShelfCount=3,tagShelfMinimum=3,rankShelfMinimum=3,tagShelfMaximumShare=.8;
function uniqueWorks(works:readonly PublicWorkDto[]){
 const seen=new Set<string>();
 return works.filter(work=>!seen.has(work.id)&&seen.add(work.id)).slice(0,shelfSize);
}
/** Tags most common first. A tag on nearly every work (회차형) tells readers nothing, so it is left out. */
export function getUsefulTags(works:readonly PublicWorkDto[]){
 const counts=new Map<string,number>();
 for(const work of works)for(const tag of new Set(work.tags))if(tag!==officialTag)counts.set(tag,(counts.get(tag)??0)+1);
 // With only a few works every shared tag is on most of them; the share says something only on a real shelf.
 return [...counts].filter(([,count])=>works.length<10||count<=works.length*tagShelfMaximumShare).sort((a,b)=>b[1]-a[1]||a[0].localeCompare(b[0],'ko')).map(([tag,count])=>({tag,count}));
}
/** Home shelves in product order: curated official works, real 7-day activity, new works, then popular tags.
 * Shelves without real works are omitted; a ranking of one or two works says nothing, so it waits for three. */
export function buildHomeShelves({works,only,ranking}:{works:readonly PublicWorkDto[];only:readonly PublicWorkDto[];ranking:readonly PublicWorkDto[]}):HomeShelf[]{
 const shelves:HomeShelf[]=[
  {id:'only',layout:'wide',title:'오직 Iruka에서만',works:uniqueWorks(only),moreHref:`/tags/${encodeURIComponent(officialTag)}`},
  {id:'ranking',layout:'rank',title:'이번 주 대화가 많았던 이야기',works:uniqueWorks(ranking),moreHref:'/ranking'},
  {id:'new',layout:'poster',title:'새로 공개된 이야기',works:uniqueWorks(works),moreHref:'/search'},
  ...getUsefulTags(works).filter(({count})=>count>=tagShelfMinimum).slice(0,tagShelfCount).map(({tag},index):HomeShelf=>({id:`tag:${tag}`,layout:index%2?'poster':'spotlight',title:`${tag} 이야기`,tag,works:uniqueWorks(works.filter(work=>work.tags.includes(tag))),moreHref:`/tags/${encodeURIComponent(tag)}`})),
 ];
 return shelves.filter(shelf=>shelf.works.length>=(shelf.layout==='rank'?rankShelfMinimum:1));
}
