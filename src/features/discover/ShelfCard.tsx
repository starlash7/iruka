import {Badge} from '@astryxdesign/core/Badge';
import {Text} from '@astryxdesign/core/Text';
import {officialTag,type PublicWorkDto} from '../../shared/contracts';
import {useReader} from './ReaderProvider';
import {WorkCover} from './WorkGrid';

/** Poster card: many works fit in one glance. The whole card is one link. */
export function ShelfCard({work}:{work:PublicWorkDto}){
 const {href}=useReader();
 const official=work.tags.includes(officialTag);
 return <a className="shelf-card" href={href(`/works/${encodeURIComponent(work.id)}`)}>
  <span className="shelf-card-cover">
   <WorkCover key={work.coverUrl} url={work.coverUrl} title={work.title}/>
   {official&&<span className="shelf-card-only"><img src="/brand/iruka-logomark.svg" alt="" width="12" height="12"/>ONLY</span>}
   {work.endingCount>0&&<span className="shelf-card-badge"><Badge variant="pink" label={`엔딩 ${work.endingCount}`}/></span>}
  </span>
  <Text weight="semibold" display="block" maxLines={2} hasTruncateTooltip={false}>{work.title}</Text>
  <Text type="supporting" display="block" maxLines={1} hasTruncateTooltip={false}>{work.creatorName??(official?'Iruka 오리지널':work.tags.slice(0,2).map(tag=>`#${tag}`).join(' '))}</Text>
 </a>;
}

/** Wide key-art card for the curated shelf. */
export function FeatureCard({work}:{work:PublicWorkDto}){
 const {href}=useReader();
 const art=work.bannerUrl??work.coverUrl;
 return <a className="feature-card" href={href(`/works/${encodeURIComponent(work.id)}`)}>
  <span className="feature-card-art">{art?<img src={art} alt="" loading="lazy" className={work.bannerUrl?'':'feature-card-art--cover'}/>:<WorkCover url={null} title={work.title}/>}</span>
  <span className="feature-card-bar"><span className="feature-card-title">{work.title}</span><span className="feature-card-start">시작</span></span>
 </a>;
}
