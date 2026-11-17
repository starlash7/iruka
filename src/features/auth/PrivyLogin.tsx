import {useEffect,useRef,useState,type FormEvent} from 'react';
import {useLogin,useLoginWithEmail,useLoginWithOAuth,usePrivy} from '@privy-io/react-auth';
import {ArrowLeft,Mail} from 'lucide-react';
import {Banner} from '@astryxdesign/core/Banner';
import {Button} from '@astryxdesign/core/Button';
import {Icon} from '@astryxdesign/core/Icon';
import {Text} from '@astryxdesign/core/Text';
import {TextInput} from '@astryxdesign/core/TextInput';
import {VStack} from '@astryxdesign/core/VStack';
import {LoginCard} from './LoginCard';
import {safeLoginReturn} from './loginRedirect';

type Phase='methods'|'email'|'code';
type Busy='google'|'send'|'verify'|'wallet'|null;
export function PrivyLogin(){
 const {ready,authenticated,user}=usePrivy();
 const [phase,setPhase]=useState<Phase>('methods');
 const [email,setEmail]=useState(''),[code,setCode]=useState(''),[error,setError]=useState('');
 const [busy,setBusy]=useState<Busy>(null),[attempts,setAttempts]=useState(0),[resendAt,setResendAt]=useState(0),[now,setNow]=useState(Date.now);
 const pending=useRef(false),walletRequested=useRef(false),initiated=useRef(false),returned=useRef(false);
 const input=useRef<HTMLInputElement>(null);
 const oauth=useLoginWithOAuth({onError:()=>{pending.current=false;setBusy(null);setError('Google 로그인이 취소되었거나 연결하지 못했어요. 다시 시도해 주세요.');}});
 const otp=useLoginWithEmail();
 const wallet=useLogin({onComplete:()=>{if(walletRequested.current){walletRequested.current=false;pending.current=false;setBusy(null);}},onError:()=>{if(walletRequested.current){walletRequested.current=false;pending.current=false;setBusy(null);setError('지갑 로그인이 취소되었거나 연결하지 못했어요. 다시 시도해 주세요.');}}});
 useEffect(()=>{if(phase!=='methods'&&!busy)input.current?.focus();},[phase,busy]);
 useEffect(()=>{if(!resendAt)return;const timer=window.setInterval(()=>{const time=Date.now();setNow(time);if(time>=resendAt)window.clearInterval(timer);},1000);return()=>window.clearInterval(timer);},[resendAt]);
 useEffect(()=>{
  if(!ready||!authenticated||!user||returned.current)return;
  if(window.location.pathname!=='/login'&&!initiated.current)return;
  returned.current=true;
  const next=safeLoginReturn(new URLSearchParams(window.location.search).get('next'));
  window.location.replace(next);
 },[ready,authenticated,user]);
 const cooldown=Math.max(0,Math.ceil((resendAt-now)/1000));
 const disabled=!ready||authenticated||!!busy||oauth.loading;
 async function google(){
  if(pending.current||disabled)return;pending.current=true;initiated.current=true;setBusy('google');setError('');
  try{await oauth.initOAuth({provider:'google'});}catch{pending.current=false;setBusy(null);setError('Google에 연결하지 못했어요. 다시 시도해 주세요.');}
 }
 async function send(event?:FormEvent){
  event?.preventDefault();if(pending.current||disabled||cooldown)return;
  const address=email.trim();if(!address)return;
  pending.current=true;initiated.current=true;setBusy('send');setError('');
  try{await otp.sendCode({email:address});setEmail(address);setCode('');setAttempts(0);setPhase('code');setResendAt(Date.now()+60000);setNow(Date.now());}
  catch{setError('인증번호를 보내지 못했어요. 이메일 주소를 확인하고 잠시 후 다시 시도해 주세요.');}
  finally{pending.current=false;setBusy(null);}
 }
 async function verify(event:FormEvent){
  event.preventDefault();if(pending.current||disabled||attempts>=5||!/^\d{6}$/.test(code))return;
  pending.current=true;initiated.current=true;setBusy('verify');setError('');
  try{await otp.loginWithCode({code});}
  catch{setAttempts(value=>value+1);setError('인증번호가 올바르지 않거나 만료되었어요. 다시 확인하거나 새 번호를 받아 주세요.');}
  finally{pending.current=false;setBusy(null);}
 }
 function openWallet(){
  if(pending.current||disabled)return;pending.current=true;initiated.current=true;walletRequested.current=true;setBusy('wallet');setError('');
  try{wallet.login({loginMethods:['wallet']});}catch{walletRequested.current=false;pending.current=false;setBusy(null);setError('지갑에 연결하지 못했어요. 다시 시도해 주세요.');}
 }
 function back(){if(disabled)return;setPhase(phase==='code'?'email':'methods');setCode('');setError('');}
 return <LoginCard disabled={disabled} busy={busy??(oauth.loading?'google':null)} message={!ready?'로그인 준비 중…':authenticated?'내 이야기로 이동 중…':undefined} error={phase==='methods'?error:undefined} showMethods={phase==='methods'} onGoogle={()=>void google()} onEmail={()=>{setPhase('email');setError('');}} onWallet={openWallet}>
  {phase!=='methods'&&<VStack gap={4} hAlign="stretch">
   <Button variant="ghost" size="sm" isDisabled={disabled} onClick={back} icon={<Icon icon={ArrowLeft}/>} label={phase==='code'?'이메일 변경':'로그인 방법 선택'}/>
   {phase==='email'?<VStack as="form" gap={4} onSubmit={(event:FormEvent)=>void send(event)} aria-busy={busy==='send'}>
    <TextInput ref={input} label="이메일 주소" type="email" htmlName="email" autoComplete="email" autoCapitalize="none" hasSpellCheck={false} inputMode="email" isRequired
     value={email} onChange={value=>{setEmail(value.slice(0,254));setError('');}} isDisabled={disabled} description="비밀번호 없이 이메일 인증번호로 로그인해요."
     status={error?{type:'error'}:undefined}/>
    {error&&<Banner status="error" title={error}/>}
    <Button variant="primary" size="lg" width="100%" type="submit" isDisabled={disabled||!email.trim()||cooldown>0} label={busy==='send'?'인증번호 보내는 중…':cooldown?`${cooldown}초 후 다시 요청`:'인증번호 받기'}/>
   </VStack>:<VStack as="form" gap={4} onSubmit={(event:FormEvent)=>void verify(event)} aria-busy={busy==='verify'}>
    <Text as="p" color="secondary"><Icon icon={Mail} size="sm"/> <Text weight="semibold" color="primary">{email}</Text>으로 인증번호를 보냈어요.</Text>
    <TextInput ref={input} label="인증번호 6자리" htmlName="code" inputMode="numeric" autoComplete="one-time-code" isRequired controlClassName="login-code"
     value={code} onChange={value=>{setCode(value.replace(/\D/g,'').slice(0,6));setError('');}} isDisabled={disabled||attempts>=5}
     description={attempts>=5?'확인 횟수를 초과했어요. 새 인증번호를 받아 주세요.':'메일이 보이지 않으면 스팸함도 확인해 주세요.'} status={error?{type:'error'}:undefined}/>
    {error&&<Banner status="error" title={error}/>}
    <Button variant="primary" size="lg" width="100%" type="submit" isDisabled={disabled||attempts>=5||code.length!==6} label={busy==='verify'?'확인하는 중…':'확인하고 시작하기'}/>
    <Button variant="ghost" width="100%" isDisabled={disabled||cooldown>0} onClick={()=>void send()} label={busy==='send'?'다시 보내는 중…':cooldown?`인증번호 다시 받기 · ${cooldown}초`:'인증번호 다시 받기'}/>
   </VStack>}
  </VStack>}
 </LoginCard>;
}
