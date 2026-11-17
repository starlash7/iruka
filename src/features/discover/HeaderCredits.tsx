import {Coins} from 'lucide-react';
import {useReader} from './ReaderProvider';
import {useResource} from './useResource';
import {ReaderSession} from './ReaderSession';
/** Signed-in header balance, linking to the credit history. Hidden while loading or on error: no placeholder number. */
export function HeaderCredits(){
 return <ReaderSession>{session=>session.identity?<Balance key={session.identity}/>:null}</ReaderSession>;
}
function Balance(){
 const {api,href}=useReader();const balance=useResource(()=>api.getBalance(),[api]);
 if(!balance.data)return null;
 const amount=balance.data.available.toLocaleString('ko-KR');
 return <a className="reader-credits" href={href('/credits')} aria-label={`테스트 크레딧 ${amount}`}><Coins size={16} aria-hidden="true"/>{amount}</a>;
}
