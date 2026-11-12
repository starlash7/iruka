import {useState} from 'react';
import {usePrivy} from '@privy-io/react-auth';
import {AlertDialog} from '@astryxdesign/core/AlertDialog';
import {Banner} from '@astryxdesign/core/Banner';
import {Button} from '@astryxdesign/core/Button';
import {VStack} from '@astryxdesign/core/VStack';
import {IrukaTheme} from '../../ui/IrukaTheme';
import {useReader} from '../discover/ReaderProvider';

export function AccountWithdrawal(){
 const {api,href}=useReader();const {logout}=usePrivy();
 const [open,setOpen]=useState(false),[busy,setBusy]=useState(false),[error,setError]=useState('');
 async function withdraw(){
  if(busy)return;setBusy(true);setError('');
  try{await api.deleteAccount();}
  catch(reason){setError(reason instanceof Error?reason.message:'탈퇴하지 못했어요. 다시 시도해 주세요.');setBusy(false);setOpen(false);return;}
  // The account is already erased; a failed SDK logout must not keep the user on this page.
  try{await logout();}catch{}
  window.location.assign(href('/'));
 }
 return <IrukaTheme><VStack gap={3} hAlign="start" className="account-withdrawal">
  <Button variant="destructive" label="회원 탈퇴" onClick={()=>setOpen(true)} isDisabled={busy}/>
  {error&&<Banner status="error" title={error}/>}
  <AlertDialog isOpen={open} onOpenChange={next=>{if(!busy)setOpen(next);}} title="정말 탈퇴할까요?"
   description="프로필, 페르소나, 대화 내용과 메모, 폴더, 찜, 작성 중인 작품이 삭제되고 되돌릴 수 없어요. 발행한 작품은 목록에서 내려가요. 같은 계정으로 다시 로그인하면 새 계정으로 시작해요."
   actionLabel="탈퇴하기" cancelLabel="취소" onAction={()=>void withdraw()} isActionLoading={busy}/>
 </VStack></IrukaTheme>;
}
