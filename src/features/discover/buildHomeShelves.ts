import {officialTag,type PublicWorkDto} from '../../shared/contracts.ts';
export interface HomeShelf {id:string;title:string;works:PublicWorkDto[];moreHref?:string;tag?:string}
const shelfSize=20,tagShelfCount=3,tagShelfMinimum=3;
function uniqueWorks(works:readonly PublicWorkDto[]){
 const seen=new Set<string>();
 return works.filter(work=>!seen.has(work.id)&&seen.add(work.id)).slice(0,shelfSize);
}
function getTopTags(works:readonly PublicWorkDto[]){
 const counts=new Map<string,number>();
 for(const work of works)for(const tag of new Set(work.tags))if(tag!==officialTag)counts.set(tag,(counts.get(tag)??0)+1);
 return [...counts].filter(([,count])=>count>=tagShelfMinimum).sort((a,b)=>b[1]-a[1]||a[0].localeCompare(b[0],'ko')).slice(0,tagShelfCount).map(([tag])=>tag);
}
/** Home shelves in product order: curated official works, stories with endings, real 7-day activity, new works, then popular tags.
 * Shelves without real works are omitted. */
export function buildHomeShelves({works,only,ranking}:{works:readonly PublicWorkDto[];only:readonly PublicWorkDto[];ranking:readonly PublicWorkDto[]}):HomeShelf[]{
 const shelves:HomeShelf[]=[
  {id:'only',title:'오직 Iruka에서만',works:uniqueWorks(only),moreHref:`/tags/${encodeURIComponent(officialTag)}`},
  {id:'endings',title:'결말이 있는 이야기',works:uniqueWorks(works.filter(work=>work.endingCount>0)),moreHref:'/search?endings=1'},
  {id:'ranking',title:'이번 주 대화가 많았던 이야기',works:uniqueWorks(ranking),moreHref:'/ranking'},
  {id:'new',title:'새로 공개된 이야기',works:uniqueWorks(works),moreHref:'/search'},
  ...getTopTags(works).map(tag=>({id:`tag:${tag}`,title:`#${tag}`,tag,works:uniqueWorks(works.filter(work=>work.tags.includes(tag))),moreHref:`/tags/${encodeURIComponent(tag)}`})),
 ];
 return shelves.filter(shelf=>shelf.works.length>0);
}
