import {Carousel} from '@astryxdesign/core/Carousel';
import {Heading} from '@astryxdesign/core/Heading';
import {Link} from '@astryxdesign/core/Link';
import {IrukaTheme} from '../../ui/IrukaTheme';
import type {HomeShelf} from './buildHomeShelves';
import {useReader} from './ReaderProvider';
import {FeatureCard,ShelfCard} from './ShelfCard';
import './home-shelves.css';

export function HomeShelves({shelves}:{shelves:readonly HomeShelf[]}){
 const {href}=useReader();
 return <IrukaTheme><div className="home-shelves" id="home-works">{shelves.map((shelf,index)=><section key={shelf.id} className="home-shelf" aria-labelledby={`home-shelf-${index}`}>
  <div className="home-shelf-heading"><Heading level={2} id={`home-shelf-${index}`}>{shelf.title}</Heading>{shelf.moreHref&&<Link href={href(shelf.moreHref)}>전체 보기</Link>}</div>
  <Carousel aria-label={shelf.title} gap={3} hasSnap>{shelf.works.map(work=>shelf.id==='only'?<FeatureCard key={work.id} work={work}/>:<ShelfCard key={work.id} work={work}/>)}</Carousel>
 </section>)}</div></IrukaTheme>;
}
