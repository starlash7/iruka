import {useEffect,useRef,useState} from 'react';
import {useLogin,useLoginWithOAuth,usePrivy} from '@privy-io/react-auth';
import {LoginCard} from './LoginCard';
import {safeLoginReturn} from './loginRedirect';

type Busy='google'|'wallet'|null;
export function PrivyLogin(){
 const {ready,authenticated,user}=usePrivy();
 const [error,setError]=useState(''),[busy,setBusy]=useState<Busy>(null);
 const pending=useRef(false),walletRequested=useRef(false),initiated=useRef(false),returned=useRef(false);
 const oauth=useLoginWithOAuth({onError:()=>{pending.current=false;setBusy(null);setError('Google 로그인이 취소되었거나 연결하지 못했어요. 다시 시도해 주세요.');}});
 const wallet=useLogin({onComplete:()=>{if(walletRequested.current){walletRequested.current=false;pending.current=false;setBusy(null);}},onError:()=>{if(walletRequested.current){walletRequested.current=false;pending.current=false;setBusy(null);setError('지갑 로그인이 취소되었거나 연결하지 못했어요. 다시 시도해 주세요.');}}});
 useEffect(()=>{
  if(!ready||!authenticated||!user||returned.current)return;
  if(window.location.pathname!=='/login'&&!initiated.current)return;
  returned.current=true;
  const next=safeLoginReturn(new URLSearchParams(window.location.search).get('next'));
  window.location.replace(next);
 },[ready,authenticated,user]);
 const disabled=!ready||authenticated||!!busy||oauth.loading;
 async function google(){
  if(pending.current||disabled)return;pending.current=true;initiated.current=true;setBusy('google');setError('');
  try{await oauth.initOAuth({provider:'google'});}catch{pending.current=false;setBusy(null);setError('Google에 연결하지 못했어요. 다시 시도해 주세요.');}
 }
 function openWallet(){
  if(pending.current||disabled)return;pending.current=true;initiated.current=true;walletRequested.current=true;setBusy('wallet');setError('');
  try{wallet.login({loginMethods:['wallet']});}catch{walletRequested.current=false;pending.current=false;setBusy(null);setError('지갑에 연결하지 못했어요. 다시 시도해 주세요.');}
 }
 return <LoginCard disabled={disabled} busy={busy??(oauth.loading?'google':null)} message={!ready?'로그인 준비 중…':authenticated?'내 이야기로 이동 중…':undefined} error={error||undefined} onGoogle={()=>void google()} onWallet={openWallet}/>;
}
