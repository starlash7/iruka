import { matchRoute, routePages } from './routes';
import { NotFoundState } from './ui/NotFoundState';
import {useReader} from './features/discover/ReaderProvider';
import {ReaderLayout} from './features/discover/ReaderLayout';

export default function App({ authEnabled = false }: { authEnabled?: boolean }) {
  const {href}=useReader();
  const route = matchRoute(window.location.pathname);
  const RoutePage = route ? routePages[route.id] : null;
  if(route&&RoutePage&&['home','ranking','search','tag','work','chat','chats'].includes(route.id))return <>
    <a className="skip-link" href="#main">본문으로 건너뛰기</a>
    <main id="main" tabIndex={-1}><RoutePage params={route.params} authEnabled={authEnabled}/></main>
  </>;
  const active = route?.id==='login'?'login':route?.id==='favorites'?'favorites':route?.id==='notifications'?'notifications':route?.id==='credits'?'credits':route?.id==='personas'?'personas':route && ['studio', 'editor'].includes(route.id) ? 'studio' : 'account';
  return <>
    <a className="skip-link" href="#main">본문으로 건너뛰기</a>
    <main id="main" tabIndex={-1}>
      <ReaderLayout active={route ? active : 'none'}><div className="reader-content reader-feature-content">
      {route && RoutePage ? <RoutePage params={route.params} authEnabled={authEnabled} />
        : <NotFoundState homeHref={href("/")} />}
      </div></ReaderLayout>
    </main>
  </>;
}
