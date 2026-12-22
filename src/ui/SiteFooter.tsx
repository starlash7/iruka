import {useReader} from '../features/discover/ReaderProvider';
import './site-footer.css';

export function SiteFooter() {
 const {href}=useReader();
 return <footer className="site-footer">
  <div className="footer-brand">
   <a className="footer-brand-link" href={href('/')} aria-label="Iruka 홈">
    <img src="/brand/iruka-logomark.svg" alt="" width="36" height="36"/>
    <img className="footer-wordmark" src="/brand/iruka-wordmark-small.webp" alt="Iruka" width="108" height="34"/>
   </a>
   <p>2026 Iruka Labs, Inc. All rights reserved.</p>
  </div>
  <nav className="footer-column" aria-label="서비스">
   <h2>서비스</h2>
   <a href={href('/')}>작품 탐색</a><a href={href('/studio')}>작품 만들기</a><a href={href('/chats')}>내 대화</a>
  </nav>
  <nav className="footer-column" aria-label="자료">
   <h2>자료</h2>
   <a href="https://docs.playiruka.space/overview" target="_blank" rel="noreferrer">서비스 안내</a>
  </nav>
  <nav className="footer-column" aria-label="문의">
   <h2>고객지원</h2><a href="mailto:hello@playiruka.space">문의하기</a>
  </nav>
 </footer>;
}
