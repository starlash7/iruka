import {Badge} from '@astryxdesign/core/Badge';
import {Text} from '@astryxdesign/core/Text';
import type {PublicWorkDto} from '../../shared/contracts';
import {useReader} from './ReaderProvider';
import {WorkCover} from './WorkGrid';

/** Compact poster card: many works fit in one glance. The whole card is one link. */
export function ShelfCard({work}:{work:PublicWorkDto}){
 const {href}=useReader();
 return <a className="shelf-card" href={href(`/works/${encodeURIComponent(work.id)}`)}>
  <span className="shelf-card-cover">
   <WorkCover key={work.coverUrl} url={work.coverUrl} title={work.title}/>
   {work.endingCount>0&&<span className="shelf-card-badge"><Badge variant="pink" label={`엔딩 ${work.endingCount}`}/></span>}
  </span>
  <Text weight="semibold" display="block" maxLines={2} hasTruncateTooltip={false}>{work.title}</Text>
  {work.description&&<Text type="supporting" display="block" maxLines={2} hasTruncateTooltip={false}>{work.description}</Text>}
  {work.tags.length>0&&<Text type="supporting" size="xsm" display="block" maxLines={1} hasTruncateTooltip={false}>{work.tags.slice(0,2).map(tag=>`#${tag}`).join(' ')}</Text>}
 </a>;
}
